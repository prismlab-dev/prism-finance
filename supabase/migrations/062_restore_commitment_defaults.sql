-- Onde as funções foram criadas com CRLF, os remendos de texto da 018 e da 025
-- não casaram e o gravador ficou sem os padrões de commitment e routing_override.
do $$
declare definition text;
begin
    definition := replace(pg_get_functiondef('public.apply_finance_changes_rowwise(bigint,jsonb,text)'::regprocedure), chr(13), '');
    definition := replace(definition,
        'select current_user_id, id, group_id, installment_number, occurrence_number, routing_override, commitment,',
        'select current_user_id, id, group_id, installment_number, occurrence_number, coalesce(r.routing_override, (select t.routing_override from public.transactions t where t.user_id = current_user_id and t.id = r.id), false), coalesce(r.commitment, (select t.commitment from public.transactions t where t.user_id = current_user_id and t.id = r.id), ''posted''),');
    if position('coalesce(r.commitment' in definition) = 0 then raise exception 'Unexpected finance writer shape'; end if;
    execute definition;
end;
$$;
