-- Correções da divisão da equipe.
-- Acerto pendente não moveu dinheiro: só acertos pagos abatem a dívida entre membros.

do $$ declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.get_team_expenses(uuid)'::regprocedure);
    revised := replace(definition, 'where r.kind = ''settlement''', 'where r.kind = ''settlement'' and r.status = ''paid''');
    if revised = definition then raise exception 'Unexpected team balance shape: settlement'; end if;
    execute revised;
end; $$;

notify pgrst, 'reload schema';
