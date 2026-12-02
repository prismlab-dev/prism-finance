-- Funções SECURITY DEFINER auxiliares dependem das verificações feitas pelas RPCs
-- públicas e não podem ser chamadas diretamente. "revoke ... from public" não
-- remove o EXECUTE que o Supabase concede por padrão a anon/authenticated.
-- Mantém só as RPCs usadas pelo cliente e os helpers usados em políticas RLS.
do $$
declare
    fn record;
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
               'is_family_admin', 'is_family_member', 'is_team_manager', 'load_finance_changes',
               'load_finance_snapshot', 'load_team_finance_changes', 'load_team_finance_snapshot',
               'remove_family_member', 'remove_team_expense', 'remove_team_member',
               'save_finance_snapshot', 'update_team', 'update_team_member_role'
           ])
    loop
        execute format('revoke all on function %s from public, anon, authenticated', fn.signature);
    end loop;
end
$$;
