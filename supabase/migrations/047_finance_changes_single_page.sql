-- Rows and tombstones keep only their latest version, so a page cut before the
-- current revision cannot reproduce an overwritten upsert or a superseded
-- tombstone. Always serve (since_revision, current_revision]: that range is
-- exactly reconstructible. revision_limit stays in the signature for callers.
do $$
declare definition text; revised text;
begin
    definition := pg_get_functiondef('public.load_finance_changes(bigint,integer)'::regprocedure);
    revised := replace(definition, 'limit least(greatest(revision_limit, 1), 200)', '');
    if revised = definition then raise exception 'Unexpected finance changes shape'; end if;
    execute revised;
end;
$$;

notify pgrst, 'reload schema';
