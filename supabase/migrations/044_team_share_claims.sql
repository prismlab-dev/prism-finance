-- Aviso de pagamento: o membro que deve uma parte avisa que já mandou, com
-- observação e comprovante opcionais. Não muda saldo nenhum; quem criou a despesa
-- continua sendo quem confirma (paidAt na própria despesa).

create table if not exists public.team_share_claims (
    team_id uuid not null references public.teams(id) on delete cascade,
    payer_id uuid not null,
    group_id text not null,
    member_id uuid not null default auth.uid(),
    note text check (note is null or char_length(note) <= 500),
    attachment_path text,
    attachment_name text check (attachment_name is null or char_length(attachment_name) <= 200),
    created_at timestamptz not null default now(),
    primary key (team_id, payer_id, group_id, member_id),
    -- O comprovante fica na pasta do próprio membro dentro da equipe.
    check (attachment_path is null or attachment_path like team_id::text || '/' || member_id::text || '/%')
);

alter table public.team_share_claims enable row level security;

drop policy if exists "team-share-claims-read" on public.team_share_claims;
create policy "team-share-claims-read" on public.team_share_claims
    for select to authenticated
    using (public.current_team_role(team_id) is not null);

drop policy if exists "team-share-claims-insert" on public.team_share_claims;
create policy "team-share-claims-insert" on public.team_share_claims
    for insert to authenticated
    with check (member_id = auth.uid() and member_id <> payer_id and public.current_team_role(team_id) is not null);

-- Quem avisou cancela o aviso; quem criou a despesa pode recusá-lo.
drop policy if exists "team-share-claims-delete" on public.team_share_claims;
create policy "team-share-claims-delete" on public.team_share_claims
    for delete to authenticated
    using ((member_id = auth.uid() or payer_id = auth.uid()) and public.current_team_role(team_id) is not null);

grant select, insert, delete on public.team_share_claims to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('team-share-proofs', 'team-share-proofs', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

-- Caminho: <equipe>/<membro>/<arquivo>. Toda a equipe lê; só o membro grava e apaga.
drop policy if exists "team-share-proofs-select" on storage.objects;
create policy "team-share-proofs-select" on storage.objects
    for select to authenticated
    using (bucket_id = 'team-share-proofs' and exists (
        select 1 from public.team_members m
         where m.team_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()));

drop policy if exists "team-share-proofs-insert" on storage.objects;
create policy "team-share-proofs-insert" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'team-share-proofs' and (storage.foldername(name))[2] = auth.uid()::text and exists (
        select 1 from public.team_members m
         where m.team_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()));

drop policy if exists "team-share-proofs-delete" on storage.objects;
create policy "team-share-proofs-delete" on storage.objects
    for delete to authenticated
    using (bucket_id = 'team-share-proofs' and (storage.foldername(name))[2] = auth.uid()::text);

notify pgrst, 'reload schema';
