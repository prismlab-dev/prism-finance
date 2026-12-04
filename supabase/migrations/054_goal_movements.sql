-- Metas viram envelopes de reservas: cada movimento reserva (+) ou devolve (−)
-- parte do saldo de uma carteira, sem transação, e uma meta pode ter dinheiro
-- em várias carteiras. Substitui as transferências marcadas com a meta, a
-- reserved_amount e a carteira única da meta (wish_items.wallet_id).

alter table public.wish_items
    add column movements jsonb not null default '[]'::jsonb
        constraint wish_items_movements_check check (jsonb_typeof(movements) = 'array');

-- Por carteira: [{wallet_id, reserved, deducted, balance}].
alter table public.goal_balances
    add column wallets jsonb not null default '[]'::jsonb;

-- Transferências marcadas (só o que entrou ou saiu da carteira da meta) e a
-- reserva viram movimentos; as transferências continuam, sem a marcação.
update public.wish_items wi
   set movements = m.items
  from (
      select x.user_id, x.goal_id,
             jsonb_agg(jsonb_build_object('id', x.id, 'wallet_id', x.wallet_id, 'amount', x.amount, 'date', x.date, 'note', x.note)
                       order by x.date, x.id) as items
        from (
            select le.user_id, t.goal_id, 'migrated:' || le.id as id, le.wallet_id, le.amount,
                   le.created_at::date::text as date, nullif(le.description, '') as note
              from public.ledger_entries le
              join public.transactions t on t.user_id = le.user_id and t.id = le.transaction_id
              join public.wish_items gi on gi.user_id = t.user_id and gi.id = t.goal_id and gi.wallet_id = le.wallet_id
            union all
            select gi.user_id, gi.id, 'migrated:reserve:' || gi.id, gi.wallet_id, gi.reserved_amount,
                   current_date::text, null
              from public.wish_items gi
             where gi.wallet_id is not null and gi.reserved_amount <> 0
        ) x
       group by x.user_id, x.goal_id
  ) m
 where wi.user_id = m.user_id and wi.id = m.goal_id;

update public.transactions set goal_id = null where goal_id is not null;

drop trigger if exists wish_items_clear_goal_tags on public.wish_items;
drop function if exists public.clear_goal_tags_on_wallet_change();
alter table public.wish_items drop column reserved_amount, drop column wallet_id;

create or replace function public.refresh_goal_balances(p_user_id uuid, p_wallet_ids text[])
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
    with settings as (
        select coalesce((select s.deduction_rule from public.goal_settings s where s.user_id = p_user_id), 'lowest_priority_first') as rule,
               (select s.deduction_goal_id from public.goal_settings s where s.user_id = p_user_id) as fixed_goal
    ), nets as (
        -- Only active goals hold money; completing a goal releases every reservation.
        select gi.id as goal_id, gi.priority, gi.created_at, m ->> 'wallet_id' as wallet_id, sum((m ->> 'amount')::numeric) as net
          from public.wish_items gi
         cross join lateral jsonb_array_elements(gi.movements) m
          join public.wallets w on w.user_id = gi.user_id and w.id = m ->> 'wallet_id'
         where gi.user_id = p_user_id and gi.status = 'active'
         group by gi.id, gi.priority, gi.created_at, m ->> 'wallet_id'
    ), reserved as (
        select n.*, greatest(0, n.net) as available from nets n
    ), wallet_deficit as (
        select r.wallet_id, sum(r.available) as total,
               least(sum(r.available), greatest(0, sum(r.available) - w.balance)) as deficit
          from reserved r
          join public.wallets w on w.user_id = p_user_id and w.id = r.wallet_id
         group by r.wallet_id, w.balance
    ), sequential as (
        -- Fill goals in order; fixed_goal puts the chosen goal first.
        select r.goal_id, r.wallet_id,
               least(r.available, greatest(0, d.deficit - (sum(r.available) over w - r.available))) as deducted
          from reserved r
          join wallet_deficit d on d.wallet_id = r.wallet_id
         cross join settings s
        window w as (
            partition by r.wallet_id
            order by coalesce(s.rule = 'fixed_goal' and r.goal_id = s.fixed_goal, false) desc, r.priority, r.created_at, r.goal_id
            rows between unbounded preceding and current row
        )
    ), proportional_base as (
        -- Floor to cents so no share exceeds its goal; leftover cents follow.
        select r.goal_id, r.wallet_id, r.available, d.deficit,
               case when d.total > 0 then floor(d.deficit * r.available / d.total * 100) / 100 else 0 end as base
          from reserved r
          join wallet_deficit d on d.wallet_id = r.wallet_id
    ), proportional as (
        select b.goal_id, b.wallet_id,
               b.base + case
                   when b.base < b.available
                    and row_number() over (partition by b.wallet_id order by (b.base < b.available) desc, b.available desc, b.goal_id)
                        <= round((b.deficit - sum(b.base) over (partition by b.wallet_id)) * 100)
                   then 0.01 else 0 end as deducted
          from proportional_base b
    ), per_wallet as (
        select r.goal_id, r.wallet_id, r.net,
               coalesce(case when s.rule = 'proportional' then p.deducted else q.deducted end, 0) as deducted
          from reserved r
         cross join settings s
          left join sequential q on q.goal_id = r.goal_id and q.wallet_id = r.wallet_id
          left join proportional p on p.goal_id = r.goal_id and p.wallet_id = r.wallet_id
    ), calc as (
        select gi.id as goal_id,
               coalesce(sum(pw.net), 0) as tagged_net,
               coalesce(sum(pw.deducted), 0) as auto_deducted,
               coalesce(sum(greatest(0, pw.net - pw.deducted)), 0) as balance,
               coalesce(jsonb_agg(jsonb_build_object('wallet_id', pw.wallet_id, 'reserved', pw.net, 'deducted', pw.deducted,
                                                     'balance', greatest(0, pw.net - pw.deducted)) order by pw.wallet_id)
                        filter (where pw.wallet_id is not null), '[]'::jsonb) as wallets
          from public.wish_items gi
          left join per_wallet pw on pw.goal_id = gi.id
         where gi.user_id = p_user_id
         group by gi.id
    )
    insert into public.goal_balances(user_id, goal_id, tagged_net, auto_deducted, balance, wallets, updated_at, version)
    select p_user_id, c.goal_id, c.tagged_net, c.auto_deducted, c.balance, c.wallets, now(),
           coalesce(nullif(current_setting('prism.finance_revision', true), '')::bigint, 0)
      from calc c
    on conflict (user_id, goal_id) do update set
        tagged_net = excluded.tagged_net,
        auto_deducted = excluded.auto_deducted,
        balance = excluded.balance,
        wallets = excluded.wallets,
        updated_at = now(),
        version = excluded.version
     where (goal_balances.tagged_net, goal_balances.auto_deducted, goal_balances.balance, goal_balances.wallets)
           is distinct from (excluded.tagged_net, excluded.auto_deducted, excluded.balance, excluded.wallets);
$$;

create or replace function public.apply_goal_changes(changes jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    current_user_id uuid := auth.uid();
    active_revision bigint := nullif(current_setting('prism.finance_revision', true), '')::bigint;
    payload jsonb := coalesce(changes #> '{upserts,wish_items}', '[]'::jsonb);
    funded_wallets text[];
begin
    if exists (
        select 1
          from jsonb_array_elements(payload) e
         cross join lateral jsonb_array_elements(case when jsonb_typeof(e -> 'movements') = 'array' then e -> 'movements' else '[]'::jsonb end) m
         where e ? 'movements'
           and (jsonb_typeof(m) <> 'object' or coalesce(m ->> 'id', '') = '' or coalesce(m ->> 'wallet_id', '') = ''
                or case when jsonb_typeof(m -> 'amount') = 'number' then (m ->> 'amount')::numeric = 0 else true end
                or coalesce(m ->> 'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    ) or exists (
        select 1 from jsonb_array_elements(payload) e
         where e ? 'movements' and jsonb_typeof(e -> 'movements') <> 'array'
    ) then
        raise exception 'GOAL_MOVEMENT_INVALID' using errcode = '22023';
    end if;

    -- Wallets that receive new money: checked against their free balance below.
    select array_agg(distinct m ->> 'wallet_id') into funded_wallets
      from jsonb_array_elements(payload) e
     cross join lateral jsonb_array_elements(e -> 'movements') m
     where e ? 'movements' and (m ->> 'amount')::numeric > 0
       and not exists (
           select 1 from public.wish_items wi
            cross join lateral jsonb_array_elements(wi.movements) old
            where wi.user_id = current_user_id and wi.id = e ->> 'id' and old ->> 'id' = m ->> 'id');

    if exists (
        select 1 from unnest(funded_wallets) fw
         where not exists (select 1 from public.wallets w where w.user_id = current_user_id and w.id = fw)
    ) then
        raise exception 'GOAL_MOVEMENT_INVALID' using errcode = '22023';
    end if;

    update public.wish_items wi set
        target_month = case when e ? 'target_month' then (e ->> 'target_month')::date else wi.target_month end,
        status = case when e ? 'status' then coalesce(e ->> 'status', 'active') else wi.status end,
        completed_at = case when e ? 'completed_at' then (e ->> 'completed_at')::timestamptz else wi.completed_at end,
        paid_amount = case when e ? 'paid_amount' then (e ->> 'paid_amount')::numeric else wi.paid_amount end,
        completion_transaction_id = case when e ? 'completion_transaction_id' then nullif(e ->> 'completion_transaction_id', '') else wi.completion_transaction_id end,
        counts_in_header = case when e ? 'counts_in_header' then (e ->> 'counts_in_header')::boolean else wi.counts_in_header end,
        movements = case when e ? 'movements' then e -> 'movements' else wi.movements end
      from jsonb_array_elements(payload) e
     where wi.user_id = current_user_id and wi.id = e ->> 'id';

    -- A goal never gives back more than it holds in a wallet.
    if exists (
        select 1
          from public.wish_items wi
         cross join lateral jsonb_array_elements(wi.movements) m
         where wi.user_id = current_user_id
           and wi.id in (select e ->> 'id' from jsonb_array_elements(payload) e where e ? 'movements')
         group by wi.id, m ->> 'wallet_id'
        having sum((m ->> 'amount')::numeric) < 0
    ) then
        raise exception 'GOAL_MOVEMENT_OVERDRAWN' using errcode = '23514';
    end if;

    -- New money fits in the wallet's free balance (balance minus every active goal's reservation there).
    if exists (
        select 1
          from unnest(funded_wallets) fw
          join public.wallets w on w.user_id = current_user_id and w.id = fw
         where (
             select coalesce(sum(greatest(0, n.net)), 0)
               from (
                   select sum((m ->> 'amount')::numeric) as net
                     from public.wish_items wi
                    cross join lateral jsonb_array_elements(wi.movements) m
                    where wi.user_id = current_user_id and wi.status = 'active' and m ->> 'wallet_id' = fw
                    group by wi.id
               ) n
         ) > w.balance
    ) then
        raise exception 'GOAL_WALLET_INSUFFICIENT' using errcode = '23514';
    end if;

    insert into public.goal_settings(user_id, deduction_rule, deduction_goal_id, header_balance_mode, updated_at, version)
    select current_user_id,
           coalesce(r.deduction_rule, 'lowest_priority_first'),
           nullif(r.deduction_goal_id, ''),
           coalesce(r.header_balance_mode, 'total'),
           now(), coalesce(active_revision, 0)
      from jsonb_to_recordset(coalesce(changes #> '{upserts,goal_settings}', '[]'::jsonb))
        as r(deduction_rule text, deduction_goal_id text, header_balance_mode text)
    on conflict (user_id) do update set
        deduction_rule = excluded.deduction_rule,
        deduction_goal_id = excluded.deduction_goal_id,
        header_balance_mode = excluded.header_balance_mode,
        updated_at = now(),
        version = excluded.version;

    -- ponytail: refreshes every goal of the user per commit; narrow to the
    -- commit's dirty wallets if accounts with many goals make this slow.
    perform public.refresh_goal_balances(current_user_id, null);

    delete from public.finance_tombstones ts
     where ts.user_id = current_user_id and ts.entity_type = 'goal_balance'
       and exists (select 1 from public.goal_balances gb where gb.user_id = ts.user_id and gb.goal_id = ts.entity_id);
end;
$$;

revoke all on function public.refresh_goal_balances(uuid, text[]) from public, anon, authenticated;
revoke all on function public.apply_goal_changes(jsonb) from public, anon, authenticated;

-- Recompute the projection and make cached clients reload the full snapshot.
do $$
declare owner uuid;
begin
    for owner in select distinct user_id from public.wish_items loop
        perform public.refresh_goal_balances(owner, null);
    end loop;
end;
$$;

insert into public.finance_sync_state(user_id, revision, updated_at, updated_by)
select distinct user_id, 1, now(), 'migration:054_goal_movements'
  from public.wish_items
on conflict (user_id) do update set
    revision = public.finance_sync_state.revision + 1,
    updated_at = now(),
    updated_by = excluded.updated_by;

notify pgrst, 'reload schema';
