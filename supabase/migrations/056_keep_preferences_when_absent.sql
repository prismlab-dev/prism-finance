-- A delta without `preferences` (ou sem `preferences.planning`) apagava o
-- planejamento inteiro (orçamentos, simulações) e os favoritos: o upsert usava
-- coalesce(..., '{}') e null. Campo ausente agora mantém o valor salvo.

do $$
declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.apply_finance_changes_rowwise(bigint,jsonb,text)'::regprocedure);
    revised := replace(definition,
        'planning = excluded.planning,',
        'planning = case when changes #> ''{preferences,planning}'' is null then public.finance_preferences.planning else excluded.planning end,');
    revised := replace(revised,
        'favorite_wallet_id = excluded.favorite_wallet_id,',
        'favorite_wallet_id = case when changes -> ''preferences'' ? ''favorite_wallet_id'' then excluded.favorite_wallet_id else public.finance_preferences.favorite_wallet_id end,');
    revised := replace(revised,
        'favorite_credit_card_id = excluded.favorite_credit_card_id,',
        'favorite_credit_card_id = case when changes -> ''preferences'' ? ''favorite_credit_card_id'' then excluded.favorite_credit_card_id else public.finance_preferences.favorite_credit_card_id end,');
    if revised = definition or position('public.finance_preferences.planning' in revised) = 0 then
        raise exception 'Unexpected apply_finance_changes_rowwise shape';
    end if;
    execute revised;
end;
$$;

revoke all on function public.apply_finance_changes_rowwise(bigint, jsonb, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
