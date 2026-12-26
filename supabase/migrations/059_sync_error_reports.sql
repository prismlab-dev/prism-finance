-- Relatórios de erro de sincronização, já anonimizados no cliente. O app só insere;
-- o bot do WhatsApp (papel zap_bot, criado fora das migrações) lê e marca notified_at. Ninguém lê pelo app.

create table if not exists public.sync_error_reports (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null default auth.uid(),
    report jsonb not null check (pg_column_size(report) <= 1000000),
    created_at timestamptz not null default now(),
    notified_at timestamptz
);

alter table public.sync_error_reports enable row level security;

drop policy if exists "sync-error-reports-insert" on public.sync_error_reports;
create policy "sync-error-reports-insert" on public.sync_error_reports
    for insert to authenticated
    with check (user_id = auth.uid());

grant insert on public.sync_error_reports to authenticated;
