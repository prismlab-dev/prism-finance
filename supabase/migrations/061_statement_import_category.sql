-- A importação passa a aceitar "category_id" em cada linha; sem ela, vale a categoria padrão.
-- Categoria de outro tipo ou de outro usuário não casa no join e cai em "Sem categoria".
do $$
declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.import_statement(bigint,text,jsonb,jsonb,text,text,uuid)'::regprocedure);
    revised := replace(definition,
        '''occurrence'', c.occurrence',
        '''occurrence'', c.occurrence, ''category_id'', statement_rows -> c.row_index ->> ''category_id''');
    revised := replace(revised, 'abs(p.amount) as amount,', 'abs(p.amount) as amount, p.category_id,');
    revised := replace(revised,
        'as p(id text, date date, amount numeric, description text)',
        'as p(id text, date date, amount numeric, description text, category_id text)');
    revised := replace(revised, 'and c.id = case when', 'and c.id = coalesce(e.category_id, case when');
    revised := replace(revised, 'else defaults ->> ''expense_category_id'' end', 'else defaults ->> ''expense_category_id'' end)');
    if position('p.category_id,' in revised) = 0 or position('coalesce(e.category_id' in revised) = 0
        or position('''category_id'', statement_rows' in revised) = 0 then
        raise exception 'Unexpected import_statement shape';
    end if;
    execute revised;
end;
$$;

notify pgrst, 'reload schema';
