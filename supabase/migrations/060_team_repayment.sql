-- Repasse/reembolso de equipe: move dinheiro entre a carteira e a equipe sem ser
-- receita nem despesa. team_expense.kind = 'repayment' fica fora da projeção da equipe
-- (a quitação continua sendo o paidAt da parte dividida).

do $$ declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.validate_team_expense()'::regprocedure);
    revised := replace(definition, 'if expense ->> ''kind'' = ''settlement'' then',
        'if expense ->> ''kind'' = ''repayment'' then
        if new.type not in (''income'', ''expense'') then
            raise exception ''TEAM_EXPENSE_INVALID'' using errcode = ''22023'';
        end if;
        return new;
    end if;

    if expense ->> ''kind'' = ''settlement'' then');
    if revised = definition then raise exception 'Unexpected team expense validator shape: repayment'; end if;
    execute revised;

    definition := pg_get_functiondef('public.team_expense_rows(uuid)'::regprocedure);
    revised := replace(definition, 'and t.status not in (''cancelled'', ''skipped'')',
        'and t.status not in (''cancelled'', ''skipped'')
       and g.team_expense ->> ''kind'' is distinct from ''repayment''');
    if revised = definition then raise exception 'Unexpected team_expense_rows shape: repayment'; end if;
    execute revised;
end; $$;

notify pgrst, 'reload schema';
