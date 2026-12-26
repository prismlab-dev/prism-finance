-- Credenciais Pluggy (uso pessoal) de cada usuário. O Client Secret dá acesso a dados
-- bancários: nenhum papel do cliente lê ou grava; só a Edge Function "pluggy-pessoal" (service_role).
create table if not exists public.pluggy_connections (
    user_id uuid primary key references auth.users(id) on delete cascade,
    client_id text not null,
    client_secret text not null,
    item_ids text[] not null,
    updated_at timestamptz not null default now()
);

alter table public.pluggy_connections enable row level security;
revoke all on table public.pluggy_connections from public, anon, authenticated;

notify pgrst, 'reload schema';
