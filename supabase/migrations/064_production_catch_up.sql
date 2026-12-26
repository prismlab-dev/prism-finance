-- A produção ficou sem a 048, a 049 e a 050. Aqui vai o estado final delas, com as
-- funções inteiras em vez de remendos por busca de texto, que falham em silêncio
-- quando o banco guarda CRLF. Onde elas já rodaram, nada muda.

-- 048: a página vai sempre até a revisão atual. As linhas guardam só a última versão,
-- então um corte no meio perderia o que foi sobrescrito depois dele.
create or replace function public.load_finance_changes(since_revision bigint DEFAULT 0, revision_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    with selected_revisions as (
        select l.revision
          from public.finance_change_log l
         where l.user_id = auth.uid() and l.revision > greatest(since_revision, 0)
         order by l.revision
    ), raw_bounds as (
        select auth.uid() as user_id,
               coalesce((select revision from public.finance_sync_state where user_id = auth.uid()), 0) as current_revision,
               min(revision) as first_revision,
               max(revision) as last_revision,
               count(*)::bigint as revision_count
          from selected_revisions
    ), bounds as (
        select rb.*,
               (
                   greatest(since_revision, 0) > rb.current_revision
                   or (
                       greatest(since_revision, 0) < rb.current_revision
                       and (
                           rb.first_revision is null
                           or rb.first_revision <> greatest(since_revision, 0) + 1
                           or rb.revision_count <> rb.last_revision - greatest(since_revision, 0)
                       )
                   )
               ) as requires_full_reload,
               case
                   when greatest(since_revision, 0) > rb.current_revision
                        or (
                            greatest(since_revision, 0) < rb.current_revision
                            and (
                                rb.first_revision is null
                                or rb.first_revision <> greatest(since_revision, 0) + 1
                                or rb.revision_count <> rb.last_revision - greatest(since_revision, 0)
                            )
                        )
                       then greatest(since_revision, 0)
                   else coalesce(rb.last_revision, greatest(since_revision, 0))
               end as until_revision
          from raw_bounds rb
    )
    select jsonb_build_object(
        'from_revision', greatest(since_revision, 0),
        'until_revision', b.until_revision,
        'current_revision', b.current_revision,
        'has_more', not b.requires_full_reload and b.until_revision > greatest(since_revision, 0) and b.until_revision < b.current_revision,
        'requires_full_reload', b.requires_full_reload,
        'changes', jsonb_build_object(
            'preferences', (select to_jsonb(p) from public.finance_preferences p where p.user_id = b.user_id and p.version > greatest(since_revision, 0) and p.version <= b.until_revision),
            'wallets', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.wallets x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'credit_cards', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.credit_cards x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'beneficiaries', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.beneficiaries x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'categories', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.categories x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'tags', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.tags x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'wish_items', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.wish_items x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'transaction_groups', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.transaction_groups x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'credit_card_invoices', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.credit_card_invoices x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'transactions', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.transactions x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'ledger_entries', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.id) from public.ledger_entries x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'transaction_tags', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.transaction_id, x.tag_id) from public.transaction_tags x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'goal_settings', (select to_jsonb(x) from public.goal_settings x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision),
            'goal_balances', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.goal_id) from public.goal_balances x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb),
            'tombstones', coalesce((select jsonb_agg(to_jsonb(x) order by x.version, x.entity_type, x.entity_id) from public.finance_tombstones x where x.user_id = b.user_id and x.version > greatest(since_revision, 0) and x.version <= b.until_revision), '[]'::jsonb)
        )
    )
      from bounds b
     where b.user_id is not null;
$function$;

-- 049: ex-membro mantém as partes que já tinha; parte nova exige membro atual.
create or replace function public.validate_team_expense()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    expense jsonb := new.team_expense;
    target_team uuid;
    share_count integer;
    share_total numeric;
begin
    -- Só valida quando o vínculo muda: quem saiu da equipe ainda edita o resto do grupo.
    if expense is null or (tg_op = 'UPDATE' and old.team_expense is not distinct from expense
                           and old.total_amount = new.total_amount and old.type = new.type) then
        return new;
    end if;

    target_team := (expense ->> 'teamId')::uuid;
    if not exists (select 1 from public.team_members where team_id = target_team and user_id = new.user_id
                   and role in ('owner', 'admin', 'member')) then
        raise exception 'TEAM_EXPENSE_NOT_MEMBER' using errcode = '42501';
    end if;

    if expense ->> 'kind' = 'repayment' then
        if new.type not in ('income', 'expense') then
            raise exception 'TEAM_EXPENSE_INVALID' using errcode = '22023';
        end if;
        return new;
    end if;

    if expense ->> 'kind' = 'settlement' then
        if new.type <> 'income' or (expense ->> 'fromMemberId')::uuid = new.user_id
           or not exists (select 1 from public.team_members where team_id = target_team and user_id = (expense ->> 'fromMemberId')::uuid) then
            raise exception 'TEAM_SETTLEMENT_INVALID' using errcode = '22023';
        end if;
        return new;
    end if;

    if expense ->> 'kind' not in ('expense', 'income') or new.type <> expense ->> 'kind'
       or coalesce(expense ->> 'mode', '') not in ('equal', 'percent', 'fixed', 'team')
       or jsonb_typeof(coalesce(expense -> 'shares', 'null'::jsonb)) <> 'array' then
        raise exception 'TEAM_EXPENSE_INVALID' using errcode = '22023';
    end if;

    select count(*), coalesce(sum((s ->> 'value')::numeric), 0)
      into share_count, share_total
      from jsonb_array_elements(expense -> 'shares') s;

    if exists (
        select 1 from jsonb_array_elements(expense -> 'shares') s
         where not exists (select 1 from public.team_members m where m.team_id = target_team and m.user_id = (s ->> 'memberId')::uuid)
              and not exists (select 1 from public.transaction_groups saved
                               where saved.user_id = new.user_id and saved.id = new.id
                                 and saved.team_expense ->> 'teamId' = expense ->> 'teamId'
                                 and saved.team_expense -> 'shares' @> jsonb_build_array(jsonb_build_object('memberId', s ->> 'memberId')))
            or (s ->> 'value')::numeric < 0
    ) or share_count <> (select count(distinct s ->> 'memberId') from jsonb_array_elements(expense -> 'shares') s) then
        raise exception 'TEAM_EXPENSE_SHARES_INVALID' using errcode = '22023';
    end if;

    if (expense ->> 'mode' = 'team' and share_count <> 0)
       or (expense ->> 'mode' <> 'team' and share_count = 0)
       or (expense ->> 'mode' = 'percent' and share_total <> 100)
       or (expense ->> 'mode' = 'fixed' and share_total <> new.total_amount) then
        raise exception 'TEAM_EXPENSE_SPLIT_MISMATCH' using errcode = '22023';
    end if;
    return new;
end;
$function$;

-- 049: as partes somam exatamente o total, com os centavos distribuídos como no
-- splitCents do app. É esse valor que o repasse precisa cobrir para quitar a parte.
create or replace function public.team_expense_rows(target_team_id uuid)
 RETURNS TABLE(transaction_id text, group_id text, payer_id uuid, kind text, mode text, title text, amount numeric, scheduled_date date, status text, from_member_id uuid, shares jsonb, category_id text, category_name text, category_icon text, category_color text, team_expense jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select t.id, g.id, g.user_id, g.team_expense ->> 'kind', g.team_expense ->> 'mode',
           coalesce(t.title, g.title), t.amount, t.scheduled_date, coalesce(g.team_expense ->> 'teamStatus', t.status),
           (g.team_expense ->> 'fromMemberId')::uuid,
           coalesce((
               select jsonb_agg(jsonb_build_object('memberId', q.member_id, 'paid', q.paid, 'settled', q.settled,
                       'amount', round((q.base + case when q.cent_rank <= q.leftover then 1 else 0 end) / 100.0, 2)) order by q.ord)
                 from (
                     select p.*, p.total_cents - sum(p.base) over () as leftover
                       from (
                           select w.*, floor(w.raw) as base,
                                  row_number() over (order by w.raw - floor(w.raw) desc, w.ord) as cent_rank
                             from (
                                 select e.s ->> 'memberId' as member_id, e.s ? 'paidAt' as paid, e.ord,
                                        case when e.s ? 'paidAt' then coalesce((e.s ->> 'settledAmount')::numeric, 0) else 0 end as settled,
                                        round(t.amount * 100) as total_cents,
                                        coalesce(round(t.amount * 100) * x.weight / nullif(sum(x.weight) over (), 0), 0) as raw
                                   from jsonb_array_elements(g.team_expense -> 'shares') with ordinality as e(s, ord),
                                        lateral (select case g.team_expense ->> 'mode' when 'equal' then 1 else (e.s ->> 'value')::numeric end) as x(weight)
                             ) w
                       ) p
                 ) q
           ), '[]'::jsonb),
           c.id, c.name, c.icon, c.color, g.team_expense
      from public.transaction_groups g
      join public.transactions t on t.user_id = g.user_id and t.group_id = g.id
      left join public.categories c on c.user_id = target_team_id and c.id = g.team_expense ->> 'categoryId'
     where g.team_expense is not null and (g.team_expense ->> 'teamId')::uuid = target_team_id
       and t.status not in ('cancelled', 'skipped')
       and g.team_expense ->> 'kind' is distinct from 'repayment'
       and not exists (select 1 from public.team_expense_exclusions x
                        where x.team_id = target_team_id and x.payer_id = g.user_id and x.group_id = g.id);
$function$;

create or replace function public.get_team_expenses(target_team_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if public.current_team_role(target_team_id) is null then
        raise exception 'TEAM_FINANCE_FORBIDDEN' using errcode = '42501';
    end if;

    return jsonb_build_object(
        'expenses', coalesce((
            select jsonb_agg(jsonb_build_object(
                'transaction_id', r.transaction_id, 'group_id', r.group_id, 'payer_id', r.payer_id, 'kind', r.kind,
                'mode', r.mode, 'title', r.title, 'amount', r.amount, 'scheduled_date', r.scheduled_date,
                'status', r.status, 'from_member_id', r.from_member_id, 'shares', r.shares,
                'category_id', r.category_id, 'category_name', r.category_name, 'category_icon', r.category_icon, 'category_color', r.category_color,
                'team_expense', r.team_expense
            ) order by r.scheduled_date desc, r.transaction_id)
              from public.team_expense_rows(target_team_id) r
        ), '[]'::jsonb),
        -- Positivo: o membro tem a receber; negativo: deve à equipe.
        'balances', coalesce((
            select jsonb_agg(jsonb_build_object('member_id', b.member_id, 'net', b.net) order by b.member_id)
              from (
                  select movement.member_id, round(sum(movement.delta), 2) as net
                    from (
                        select r.payer_id as member_id, (case r.kind when 'income' then -1 else 1 end) * (case when (s ->> 'paid')::boolean then (s ->> 'settled')::numeric else (s ->> 'amount')::numeric end) as delta
                          from public.team_expense_rows(target_team_id) r, jsonb_array_elements(r.shares) s
                         where r.kind in ('expense', 'income') and (s ->> 'memberId')::uuid <> r.payer_id
                        union all
                        select (s ->> 'memberId')::uuid, (case r.kind when 'income' then 1 else -1 end) * (case when (s ->> 'paid')::boolean then (s ->> 'settled')::numeric else (s ->> 'amount')::numeric end)
                          from public.team_expense_rows(target_team_id) r, jsonb_array_elements(r.shares) s
                         where r.kind in ('expense', 'income') and (s ->> 'memberId')::uuid <> r.payer_id
                        union all
                        select r.from_member_id, r.amount from public.team_expense_rows(target_team_id) r where r.kind = 'settlement' and r.status = 'paid'
                        union all
                        select r.payer_id, -r.amount from public.team_expense_rows(target_team_id) r where r.kind = 'settlement' and r.status = 'paid'
                    ) movement
                   group by movement.member_id
              ) b
        ), '[]'::jsonb)
    );
end;
$function$;

-- 050: função interna SECURITY DEFINER não pode ser chamada direto pela API. A lista
-- inclui as RPCs criadas depois da 050 (importação de extrato).
do $$
declare fn record;
begin
    for fn in
        select p.oid::regprocedure as signature
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.prosecdef
           and p.proname <> all (array[
               'accept_family_invite', 'accept_team_invite', 'apply_finance_changes',
               'apply_team_finance_changes', 'cancel_family_invite', 'cancel_team_invite',
               'create_family', 'create_family_invite', 'create_team', 'create_team_invite',
               'current_team_role', 'delete_own_account', 'delete_team', 'get_current_family',
               'get_current_family_context', 'get_current_team', 'get_team_expenses',
               'import_statement', 'is_family_admin', 'is_family_member', 'is_team_manager',
               'list_statement_imports', 'load_finance_changes', 'load_finance_snapshot',
               'load_team_finance_changes', 'load_team_finance_snapshot', 'preview_statement_import',
               'remove_family_member', 'remove_team_expense', 'remove_team_member',
               'save_finance_snapshot', 'undo_statement_import', 'update_team', 'update_team_member_role'
           ])
    loop
        execute format('revoke all on function %s from public, anon, authenticated', fn.signature);
    end loop;
end
$$;

notify pgrst, 'reload schema';
