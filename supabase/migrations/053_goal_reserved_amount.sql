-- Metas: "Reservar na carteira" marca parte do saldo da carteira da meta
-- como dela, sem transação. O saldo da meta passa a ser as transferências
-- marcadas + a reserva; livre, topo e desconto seguem refresh_goal_balances.

alter table public.wish_items
    add column reserved_amount numeric(14, 2) not null default 0
        constraint wish_items_reserved_amount_check check (reserved_amount >= 0);

-- A reserva pertence à carteira: trocar a carteira da meta zera a reserva.
create or replace function public.clear_goal_tags_on_wallet_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    update public.transactions t set goal_id = null
     where t.user_id = new.user_id and t.goal_id = new.id;
    update public.wish_items wi set reserved_amount = 0
     where wi.user_id = new.user_id and wi.id = new.id and wi.reserved_amount <> 0;
    return null;
end;
$$;

create or replace function public.refresh_goal_balances(p_user_id uuid, p_wallet_ids text[])
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
    with settings as (
        select coalesce((select s.deduction_rule from public.goal_settings s where s.user_id = p_user_id), 'lowest_priority_first') as rule,
               (select s.deduction_goal_id from public.goal_settings s where s.user_id = p_user_id) as fixed_goal
    ), goals as (
        -- Only paid money counts: tagged ledger entries in the goal's own wallet.
        select gi.id as goal_id, gi.wallet_id, gi.priority, gi.created_at,
               case when gi.status = 'active' and gi.wallet_id is not null then coalesce((
                   select sum(le.amount)
                     from public.ledger_entries le
                     join public.transactions t on t.user_id = le.user_id and t.id = le.transaction_id
                    where le.user_id = gi.user_id and le.wallet_id = gi.wallet_id and t.goal_id = gi.id
               ), 0) + gi.reserved_amount else 0 end as tagged_net
          from public.wish_items gi
         where gi.user_id = p_user_id
           and (p_wallet_ids is null or gi.wallet_id = any(p_wallet_ids))
    ), reserved as (
        select g.*, greatest(0, g.tagged_net) as available from goals g where g.wallet_id is not null
    ), wallet_deficit as (
        select r.wallet_id, sum(r.available) as total,
               least(sum(r.available), greatest(0, sum(r.available) - w.balance)) as deficit
          from reserved r
          join public.wallets w on w.user_id = p_user_id and w.id = r.wallet_id
         group by r.wallet_id, w.balance
    ), sequential as (
        -- Fill goals in order; fixed_goal puts the chosen goal first.
        select r.goal_id,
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
        -- Each goal with room takes at most one leftover cent, largest first,
        -- so the total equals the deficit exactly.
        select b.goal_id,
               b.base + case
                   when b.base < b.available
                    and row_number() over (partition by b.wallet_id order by (b.base < b.available) desc, b.available desc, b.goal_id)
                        <= round((b.deficit - sum(b.base) over (partition by b.wallet_id)) * 100)
                   then 0.01 else 0 end as deducted
          from proportional_base b
    ), calc as (
        select g.goal_id, g.tagged_net,
               coalesce(case when s.rule = 'proportional' then p.deducted else q.deducted end, 0) as auto_deducted
          from goals g
         cross join settings s
          left join sequential q on q.goal_id = g.goal_id
          left join proportional p on p.goal_id = g.goal_id
    )
    insert into public.goal_balances(user_id, goal_id, tagged_net, auto_deducted, balance, updated_at, version)
    select p_user_id, c.goal_id, c.tagged_net, c.auto_deducted,
           greatest(0, c.tagged_net - c.auto_deducted), now(),
           coalesce(nullif(current_setting('prism.finance_revision', true), '')::bigint, 0)
      from calc c
    on conflict (user_id, goal_id) do update set
        tagged_net = excluded.tagged_net,
        auto_deducted = excluded.auto_deducted,
        balance = excluded.balance,
        updated_at = now(),
        version = excluded.version
     where (goal_balances.tagged_net, goal_balances.auto_deducted, goal_balances.balance)
           is distinct from (excluded.tagged_net, excluded.auto_deducted, excluded.balance);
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
begin
    -- A goal moved to another wallet loses its tags (trigger), before new tags apply.
    update public.wish_items wi set
        target_month = case when e ? 'target_month' then (e ->> 'target_month')::date else wi.target_month end,
        wallet_id = case when e ? 'wallet_id' then nullif(e ->> 'wallet_id', '') else wi.wallet_id end,
        status = case when e ? 'status' then coalesce(e ->> 'status', 'active') else wi.status end,
        completed_at = case when e ? 'completed_at' then (e ->> 'completed_at')::timestamptz else wi.completed_at end,
        paid_amount = case when e ? 'paid_amount' then (e ->> 'paid_amount')::numeric else wi.paid_amount end,
        completion_transaction_id = case when e ? 'completion_transaction_id' then nullif(e ->> 'completion_transaction_id', '') else wi.completion_transaction_id end,
        counts_in_header = case when e ? 'counts_in_header' then (e ->> 'counts_in_header')::boolean else wi.counts_in_header end,
        reserved_amount = case when e ? 'reserved_amount' then coalesce((e ->> 'reserved_amount')::numeric, 0) else wi.reserved_amount end
      from jsonb_array_elements(coalesce(changes #> '{upserts,wish_items}', '[]'::jsonb)) e
     where wi.user_id = current_user_id and wi.id = e ->> 'id';

    update public.transactions t set goal_id = nullif(e ->> 'goal_id', '')
      from jsonb_array_elements(coalesce(changes #> '{upserts,transactions}', '[]'::jsonb)) e
     where t.user_id = current_user_id and t.id = e ->> 'id' and e ? 'goal_id'
       and t.goal_id is distinct from nullif(e ->> 'goal_id', '');

    -- Tagged transactions edited directly or through their group must still
    -- move money in or out of the goal's wallet.
    if exists (
        select 1
          from public.transactions t
          join public.wish_items gi on gi.user_id = t.user_id and gi.id = t.goal_id
          left join public.transaction_groups g on g.user_id = t.user_id and g.id = t.group_id
         where t.user_id = current_user_id
           and (t.id in (select e ->> 'id' from jsonb_array_elements(coalesce(changes #> '{upserts,transactions}', '[]'::jsonb)) e)
                or t.group_id in (select e ->> 'id' from jsonb_array_elements(coalesce(changes #> '{upserts,transaction_groups}', '[]'::jsonb)) e))
           and (gi.wallet_id is null
                or gi.wallet_id is distinct from public.resolve_transaction_routing(t.source_wallet_id, g.source_wallet_id, t.routing_override)
                   and gi.wallet_id is distinct from public.resolve_transaction_routing(t.destination_wallet_id, g.destination_wallet_id, t.routing_override))
    ) then
        raise exception 'GOAL_WALLET_MISMATCH' using errcode = '23514';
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

    -- A goal recreated with a previously deleted id supersedes its tombstone.
    delete from public.finance_tombstones ts
     where ts.user_id = current_user_id and ts.entity_type = 'goal_balance'
       and exists (select 1 from public.goal_balances gb where gb.user_id = ts.user_id and gb.goal_id = ts.entity_id);
end;
$$;

notify pgrst, 'reload schema';
