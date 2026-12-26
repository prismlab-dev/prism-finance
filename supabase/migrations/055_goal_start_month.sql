-- Metas: mês em que a pessoa começa a guardar. null = mês em que a meta foi criada.

alter table public.wish_items add column start_month date;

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
        start_month = case when e ? 'start_month' then (e ->> 'start_month')::date else wi.start_month end,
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

revoke all on function public.apply_goal_changes(jsonb) from public, anon, authenticated;

notify pgrst, 'reload schema';
