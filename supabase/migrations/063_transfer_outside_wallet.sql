-- Transferência com uma ponta fora do app ("Nenhuma carteira"): basta uma das
-- carteiras, e só ela movimenta saldo.
alter table public.transaction_groups drop constraint if exists transaction_groups_transfer_wallets_check;
alter table public.transaction_groups add constraint transaction_groups_transfer_wallets_check
    check (type <> 'transfer' or (source_wallet_id is distinct from destination_wallet_id and credit_card_id is null)) not valid;

-- O chr(13) cobre bancos em que as funções foram criadas com CRLF.
do $$
declare definition text; revised text;
begin
    definition := replace(pg_get_functiondef('public.rebuild_transaction_ledger(uuid,text)'::regprocedure), chr(13), '');
    revised := regexp_replace(definition,
        'elsif tx\.type = ''transfer'' and source_wallet is not null then(.*?)if destination_wallet is not null and destination_wallet <> source_wallet then',
        'elsif tx.type = ''transfer'' then
        if source_wallet is not null then\1end if;

        if destination_wallet is not null and destination_wallet is distinct from source_wallet then');
    if revised = definition then raise exception 'Unexpected rebuild_transaction_ledger shape'; end if;
    execute revised;

    definition := replace(pg_get_functiondef('public.sync_finance_transactions_batch(jsonb,jsonb)'::regprocedure), chr(13), '');
    revised := regexp_replace(definition,
        '(resolve_transaction_routing\(t\.destination_wallet_id, g\.destination_wallet_id, t\.routing_override\)\s+)<>(\s+public\.resolve_transaction_routing\(t\.source_wallet_id)',
        '\1is distinct from\2');
    if revised = definition then raise exception 'Unexpected sync_finance_transactions_batch shape'; end if;
    execute revised;
end;
$$;
