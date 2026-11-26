-- Correções da divisão da equipe.
-- Acerto pendente não moveu dinheiro: só acertos pagos abatem a dívida entre membros.

do $$ declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.get_team_expenses(uuid)'::regprocedure);
    revised := replace(definition, 'where r.kind = ''settlement''', 'where r.kind = ''settlement'' and r.status = ''paid''');
    if revised = definition then raise exception 'Unexpected team balance shape: settlement'; end if;
    execute revised;
end; $$;

-- Partes em centavos somando o total: R$ 0,02 entre 3 vira 0,01 + 0,01 + 0,00, não 3 x 0,01.
-- Cada parte leva o piso da sua fração; os centavos que sobram vão para as maiores
-- frações e, no empate, para a ordem da lista (splitCents no cliente faz o mesmo).
do $$ declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.team_expense_rows(uuid)'::regprocedure);
    revised := regexp_replace(definition,
        $re$select jsonb_agg\(jsonb_build_object\('memberId', s ->> 'memberId', 'paid', s \? 'paidAt', 'amount', round\(.*?from jsonb_array_elements\(g\.team_expense -> 'shares'\) s$re$,
        $sql$select jsonb_agg(jsonb_build_object('memberId', q.member_id, 'paid', q.paid,
                       'amount', round((q.base + case when q.cent_rank <= q.leftover then 1 else 0 end) / 100.0, 2)) order by q.ord)
                 from (
                     select p.*, p.total_cents - sum(p.base) over () as leftover
                       from (
                           select w.*, floor(w.raw) as base,
                                  row_number() over (order by w.raw - floor(w.raw) desc, w.ord) as cent_rank
                             from (
                                 select e.s ->> 'memberId' as member_id, e.s ? 'paidAt' as paid, e.ord,
                                        round(t.amount * 100) as total_cents,
                                        coalesce(round(t.amount * 100) * x.weight / nullif(sum(x.weight) over (), 0), 0) as raw
                                   from jsonb_array_elements(g.team_expense -> 'shares') with ordinality as e(s, ord),
                                        lateral (select case g.team_expense ->> 'mode' when 'equal' then 1 else (e.s ->> 'value')::numeric end) as x(weight)
                             ) w
                       ) p
                 ) q$sql$);
    if revised = definition then raise exception 'Unexpected team_expense_rows shape: shares'; end if;
    execute revised;
end; $$;

-- Ex-membro: as partes que ele já tinha na despesa continuam valendo e podem ser
-- quitadas ou editadas; parte nova (ou numa equipe diferente) exige membro atual.
-- Compara com a linha já gravada, não com OLD: o upsert dispara o BEFORE INSERT antes do conflito.
do $$ declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.validate_team_expense()'::regprocedure);
    revised := replace(definition,
        'where not exists (select 1 from public.team_members m where m.team_id = target_team and m.user_id = (s ->> ''memberId'')::uuid)',
        'where not exists (select 1 from public.team_members m where m.team_id = target_team and m.user_id = (s ->> ''memberId'')::uuid)
              and not exists (select 1 from public.transaction_groups saved
                               where saved.user_id = new.user_id and saved.id = new.id
                                 and saved.team_expense ->> ''teamId'' = expense ->> ''teamId''
                                 and saved.team_expense -> ''shares'' @> jsonb_build_array(jsonb_build_object(''memberId'', s ->> ''memberId'')))');
    if revised = definition then raise exception 'Unexpected team expense validator shape: former member'; end if;
    execute revised;
end; $$;

-- Acerto parcial: a parte confirmada guarda em settledAmount quanto dela já tinha vindo
-- por acertos. Esse valor continua como dívida da parte, para o acerto (que segue nos
-- saldos) não ser contado duas vezes; a projeção devolve "settled" por parte.
do $$ declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.team_expense_rows(uuid)'::regprocedure);
    revised := replace(definition, 'jsonb_build_object(''memberId'', q.member_id, ''paid'', q.paid,',
        'jsonb_build_object(''memberId'', q.member_id, ''paid'', q.paid, ''settled'', q.settled,');
    revised := replace(revised, 'select e.s ->> ''memberId'' as member_id, e.s ? ''paidAt'' as paid, e.ord,',
        'select e.s ->> ''memberId'' as member_id, e.s ? ''paidAt'' as paid, e.ord,
                                        case when e.s ? ''paidAt'' then coalesce((e.s ->> ''settledAmount'')::numeric, 0) else 0 end as settled,');
    if revised = definition then raise exception 'Unexpected team_expense_rows shape: settled'; end if;
    execute revised;

    definition := pg_get_functiondef('public.get_team_expenses(uuid)'::regprocedure);
    revised := replace(replace(definition,
        '(s ->> ''amount'')::numeric', '(case when (s ->> ''paid'')::boolean then (s ->> ''settled'')::numeric else (s ->> ''amount'')::numeric end)'),
        ' and not (s ->> ''paid'')::boolean', '');
    if revised = definition then raise exception 'Unexpected team balance shape: settled'; end if;
    execute revised;
end; $$;

notify pgrst, 'reload schema';
