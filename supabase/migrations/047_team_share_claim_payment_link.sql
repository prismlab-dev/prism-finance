-- Despesa pessoal lançada por quem avisou que pagou: liga o aviso a ela, para a
-- lista pessoal mostrar que aquela despesa é o pagamento da parte na equipe.
-- Só um id do livro do próprio membro; a equipe não lê nada além dele.

alter table public.team_share_claims add column if not exists payment_transaction_id text
    check (payment_transaction_id is null or char_length(payment_transaction_id) <= 200);

drop policy if exists "team-share-claims-update" on public.team_share_claims;
create policy "team-share-claims-update" on public.team_share_claims
    for update to authenticated
    using (member_id = auth.uid())
    with check (member_id = auth.uid());

-- Quem avisou só pode mudar o vínculo, nunca a parte, a mensagem ou o comprovante.
grant update (payment_transaction_id) on public.team_share_claims to authenticated;

notify pgrst, 'reload schema';
