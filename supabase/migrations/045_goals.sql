-- Metas: wish_items gain a wallet, a target month and a completion state.
-- Money "in" a goal is derived server-side from goal-tagged ledger entries;
-- when an outflow overdraws a wallet's free balance, the deficit is deducted
-- from its active goals according to the user's goal_settings.

alter table public.wish_items
    add column target_month date,
    add column wallet_id text,
    add column status text not null default 'active'
        constraint wish_items_status_check check (status in ('active', 'completed')),
    add column completed_at timestamptz,
    add column paid_amount numeric(14, 2),
    add column completion_transaction_id text,
    add column counts_in_header boolean,
    add constraint wish_items_wallet_fk foreign key (user_id, wallet_id)
        references public.wallets(user_id, id) on delete set null (wallet_id);
create index wish_items_user_wallet_idx on public.wish_items(user_id, wallet_id) where wallet_id is not null;

alter table public.transactions
    add column goal_id text,
    add constraint transactions_goal_fk foreign key (user_id, goal_id)
        references public.wish_items(user_id, id) on delete set null (goal_id);
create index transactions_user_goal_idx on public.transactions(user_id, goal_id) where goal_id is not null;

create table public.goal_settings (
    user_id uuid primary key references public.finance_owners(id) on delete cascade,
    deduction_rule text not null default 'lowest_priority_first'
        check (deduction_rule in ('lowest_priority_first', 'proportional', 'fixed_goal')),
    deduction_goal_id text,
    header_balance_mode text not null default 'total'
        check (header_balance_mode in ('free_only', 'total')),
    updated_at timestamptz not null default now(),
    version bigint not null default 0,
    foreign key (user_id, deduction_goal_id) references public.wish_items(user_id, id)
        on delete set null (deduction_goal_id)
);
alter table public.goal_settings enable row level security;
create policy "goal-settings-own-select" on public.goal_settings
    for select using (user_id = auth.uid());
revoke all on public.goal_settings from public, anon, authenticated;
grant select on public.goal_settings to authenticated;
create trigger goal_settings_stamp_version before update on public.goal_settings
    for each row execute function public.stamp_finance_row_version();

create table public.goal_balances (
    user_id uuid not null,
    goal_id text not null,
    tagged_net numeric(14, 2) not null default 0,
    auto_deducted numeric(14, 2) not null default 0,
    balance numeric(14, 2) not null default 0,
    updated_at timestamptz not null default now(),
    version bigint not null default 0,
    primary key (user_id, goal_id),
    foreign key (user_id, goal_id) references public.wish_items(user_id, id) on delete cascade
);
alter table public.goal_balances enable row level security;
create policy "goal-balances-own-select" on public.goal_balances
    for select using (user_id = auth.uid());
revoke all on public.goal_balances from public, anon, authenticated;
grant select on public.goal_balances to authenticated;

-- A deleted goal removes its projection; clients learn it through a tombstone.
alter table public.finance_tombstones drop constraint finance_tombstones_entity_type_check;
alter table public.finance_tombstones add constraint finance_tombstones_entity_type_check check (entity_type in (
    'wallet', 'credit_card', 'beneficiary', 'category', 'tag', 'wish_item',
    'transaction_group', 'credit_card_invoice', 'transaction',
    'ledger_entry', 'transaction_tag', 'goal_balance'
));

create or replace function public.record_goal_balance_tombstone()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    active_revision bigint := nullif(current_setting('prism.finance_revision', true), '')::bigint;
begin
    if coalesce(active_revision, 0) < 1 then
        return old;
    end if;
    insert into public.finance_tombstones(user_id, entity_type, entity_id, related_id, version, deleted_at, deleted_by)
    values (old.user_id, 'goal_balance', old.goal_id, '', active_revision, now(),
            nullif(current_setting('prism.finance_client_id', true), ''))
    on conflict (user_id, entity_type, entity_id, related_id) do update set
        version = excluded.version, deleted_at = excluded.deleted_at, deleted_by = excluded.deleted_by;
    return old;
end;
$$;
create trigger goal_balances_record_tombstone after delete on public.goal_balances
    for each row execute function public.record_goal_balance_tombstone();

-- Money tagged to a goal belongs to the goal's wallet; when the goal moves
-- (or its wallet is deleted) the old tags no longer mean anything.
create or replace function public.clear_goal_tags_on_wallet_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    update public.transactions t set goal_id = null
     where t.user_id = new.user_id and t.goal_id = new.id;
    return null;
end;
$$;
create trigger wish_items_clear_goal_tags after update of wallet_id on public.wish_items
    for each row when (old.wallet_id is distinct from new.wallet_id)
    execute function public.clear_goal_tags_on_wallet_change();

-- Recomputes goal_balances for the user's goals (all wallets when p_wallet_ids is null).
-- reserved = greatest(0, tagged_net); free = wallet.balance - sum(reserved);
-- a negative free is deducted from the goals per goal_settings.deduction_rule.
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
               ), 0) else 0 end as tagged_net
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

-- Applies the goal fields of a delta after the base writer ran. Only keys
-- present in the payload are written, so older clients keep stored values
-- and newer ones can clear a field with null.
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
        counts_in_header = case when e ? 'counts_in_header' then (e ->> 'counts_in_header')::boolean else wi.counts_in_header end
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

create or replace function public.apply_finance_changes(
    expected_revision bigint,
    changes jsonb,
    client_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    commit_result jsonb;
    committed_revision bigint;
begin
    if jsonb_array_length(coalesce(changes #> '{upserts,goal_balances}', '[]'::jsonb)) > 0
       or exists (
           select 1
             from jsonb_to_recordset(coalesce(changes -> 'deletes', '[]'::jsonb)) as d(entity_type text)
            where d.entity_type = 'goal_balance'
       ) then
        raise exception 'GOAL_BALANCES_READ_ONLY' using errcode = '22023';
    end if;

    -- Clients prior to protocol 2 still receive the original response shape.
    if (case
           when coalesce(changes ->> 'protocol_version', '') ~ '^[0-9]+$'
               then (changes ->> 'protocol_version')::integer
           else 0
       end) < 2
       and coalesce(client_id, '') not like '%:safe-snapshot-adapter' then
        commit_result := public.apply_finance_changes_rowwise(expected_revision, changes, client_id);
        perform public.apply_goal_changes(changes);
        return commit_result || jsonb_build_object('snapshot', public.load_finance_snapshot());
    end if;

    perform set_config('prism.compact_finance_commit', 'on', true);
    commit_result := public.apply_finance_changes_rowwise(expected_revision, changes, client_id);
    perform public.apply_goal_changes(changes);
    perform set_config('prism.compact_finance_commit', 'off', true);

    committed_revision := (commit_result ->> 'revision')::bigint;
    return jsonb_build_object(
        'revision', committed_revision,
        'changes', public.load_finance_changes(expected_revision, 1)
    );
end;
$$;

-- Internal writers are reachable only through apply_finance_changes.
revoke all on function public.apply_finance_changes_rowwise(bigint, jsonb, text) from public, anon, authenticated;
revoke all on function public.refresh_goal_balances(uuid, text[]) from public, anon, authenticated;
revoke all on function public.apply_goal_changes(jsonb) from public, anon, authenticated;
revoke all on function public.record_goal_balance_tombstone() from public, anon, authenticated;
revoke all on function public.clear_goal_tags_on_wallet_change() from public, anon, authenticated;

-- Extend the loaders and the effective view in place, failing the migration
-- if their shape drifted.
do $$
declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.load_finance_snapshot_full()'::regprocedure);
    revised := replace(definition, '''transaction_tags'', s.transaction_tags',
        '''transaction_tags'', s.transaction_tags,
                             ''goal_settings'', (select to_jsonb(gs) from public.goal_settings gs where gs.user_id = auth.uid()),
                             ''goal_balances'', coalesce((select jsonb_agg(to_jsonb(gb) order by gb.goal_id) from public.goal_balances gb where gb.user_id = auth.uid()), ''[]''::jsonb)');
    if revised = definition then raise exception 'Unexpected finance snapshot shape'; end if;
    execute revised;

    definition := pg_get_functiondef('public.load_finance_changes(bigint,integer)'::regprocedure);
    revised := replace(definition, '''tombstones'', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.entity_type',
        '''goal_settings'', (select to_jsonb(x) from public.goal_settings x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision),
            ''goal_balances'', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.goal_id) from public.goal_balances x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), ''[]''::jsonb),
            ''tombstones'', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.entity_type');
    if revised = definition then raise exception 'Unexpected finance changes shape'; end if;
    execute revised;

    -- New columns go last: create or replace view cannot reorder existing ones.
    definition := pg_get_viewdef('public.effective_transactions'::regclass, true);
    revised := regexp_replace(definition, '\s+FROM\s+transactions t\s', ', t.goal_id FROM transactions t ');
    if revised = definition then raise exception 'Unexpected effective_transactions shape'; end if;
    execute 'create or replace view public.effective_transactions with (security_invoker=true) as ' || revised;
end;
$$;

-- planning.wishlistSelections -> wish_items.target_month (earliest month not in the past).
update public.wish_items wi
   set target_month = (s.month_key || '-01')::date
  from (
      select p.user_id, e ->> 'wishItemId' as item_id, min(e ->> 'monthKey') as month_key
        from public.finance_preferences p
        cross join lateral jsonb_array_elements(
            case when jsonb_typeof(p.planning -> 'wishlistSelections') = 'array'
                 then p.planning -> 'wishlistSelections' else '[]'::jsonb end) e
       where jsonb_typeof(e) = 'object'
         and e ->> 'monthKey' ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
         and e ->> 'monthKey' >= to_char(now(), 'YYYY-MM')
       group by p.user_id, e ->> 'wishItemId'
  ) s
 where wi.user_id = s.user_id and wi.id = s.item_id;

-- Publish an unlogged revision for every touched owner: cached clients see the
-- change-log gap and reload the full snapshot (target_month, goal_balances).
insert into public.finance_sync_state(user_id, revision, updated_at, updated_by)
select owner_id, 1, now(), 'migration:045_goals'
  from (
      select user_id as owner_id from public.wish_items
      union
      select user_id from public.finance_preferences where planning ? 'wishlistSelections'
  ) owners
on conflict (user_id) do update set
    revision = public.finance_sync_state.revision + 1,
    updated_at = now(),
    updated_by = excluded.updated_by;

update public.finance_preferences
   set planning = planning - 'wishlistSelections'
 where planning ? 'wishlistSelections';

insert into public.goal_balances(user_id, goal_id, version)
select wi.user_id, wi.id, s.revision
  from public.wish_items wi
  join public.finance_sync_state s on s.user_id = wi.user_id
on conflict do nothing;

notify pgrst, 'reload schema';
