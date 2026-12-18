# Persistência financeira

## Modelo de consistência

O PostgreSQL é a fonte de verdade. O estado React e o backup local são cache e mecanismo de recuperação; eles não podem definir saldos, totais de fatura, permissões familiares ou a ordem global das gravações.

Cada usuário possui uma revisão monotônica em `finance_sync_state`. O boot lê todos os dados com uma única chamada a `load_finance_snapshot()`; atualizações posteriores consomem páginas de revisões completas por `load_finance_changes()`. Gravações enviam deltas para `apply_finance_changes(expected_revision, changes, client_id)`.

A gravação:

1. bloqueia a linha de revisão do usuário;
2. rejeita uma revisão-base obsoleta;
3. aplica upserts e deleções explícitas na mesma transação;
4. registra tombstones e a auditoria da revisão;
5. atualiza projeções financeiras e publica a nova revisão somente no commit.

Isso elimina a janela na qual a aplicação podia combinar tabelas de revisões diferentes e elimina a dependência do limite de paginação do PostgREST. Uma lista vazia em um delta não significa “apague a tabela”.

## Conflitos e deleções

As tabelas financeiras possuem `version` e `updated_at`. Deleções são registradas em `finance_tombstones` com a mesma revisão do commit. Em um conflito, o cliente recarrega o snapshot confirmado e faz um merge de três vias por campo: edições independentes na mesma entidade são combinadas. Uma deleção confirmada pelo servidor vence uma alteração feita sobre uma base obsoleta, evitando ressurreição acidental em outro dispositivo. Exclusões locais são reaplicadas sobre os dados confirmados (`rebaseLocalDeletions.ts`): excluir um cartão preserva as parcelas que outro dispositivo já moveu para fora dele, e a exclusão de uma compra é desfeita se a fatura dela recebeu pagamento enquanto isso.

Cada entidade removida por cascata recebe seu próprio tombstone. Ações `SET NULL` também atualizam `version`, portanto consumidores incrementais recebem tanto a remoção do pai quanto os filhos removidos ou desvinculados. O snapshot canônico continua sendo o fallback para lacunas de revisão.

`save_finance_snapshot` permanece temporariamente disponível como adaptador não destrutivo para clientes antigos: ele converte o snapshot em upserts, nunca interpreta ausência como deleção e ignora entidades que já possuem tombstone. Assim, paginação, coleções vazias ou caches antigos não apagam nem ressuscitam dados. Deleções e recriações intencionais exigem `apply_finance_changes`; remova o adaptador depois do rollout.

## Invariantes no banco

- lançamentos do ledger são projeções determinísticas das transações pagas; o RPC rejeita upserts/deletes de ledger vindos do cliente e marcar/desmarcar pagamento cria ou remove as partidas no PostgreSQL;
- `wallets.balance` e `ledger_entries.balance_after` são recalculados a partir de `initial_balance + ledger_entries.amount`.
- `credit_card_invoices.total_amount` é recalculado a partir das transações ligadas à fatura.
- `credit_card_invoices.paid_amount` é a soma das transações pagas ligadas por `payment_for_invoice_id`; o frontend já persiste esse vínculo e o marcador em notas continua apenas como compatibilidade para clientes antigos durante o rollout.
- pagamentos que excedem o total da fatura são rejeitados antes de gerar débito no ledger.
- uma transação paga precisa ter `paid_at`; outros estados não podem ter `paid_at`;
- valores de fatura, desejos, limites e totais possuem limites não negativos;
- ciclos de fatura e números de parcela não podem se repetir no mesmo escopo;
- uma transação ligada a uma fatura deve resolver para o mesmo cartão;
- ao excluir um cartão, parcelas movidas para outro cartão ou carteira passam para um novo grupo; `removed_installments` guarda as apagadas (número, valor, data, cartão) e `total_amount` continua sendo a soma das que existem; os pagamentos de fatura feitos por carteira são apagados ou, se o usuário preferir, perdem o vínculo com a fatura e ficam como despesas comuns;
- FKs compostas impedem referências a entidades de outro usuário;
- ações `SET NULL` de FKs compostas nomeiam apenas a coluna opcional, preservando o `user_id`; carteiras/cartões removidos em definitivo propagam `CASCADE` para operações dependentes;
- deleções de transações/faturas removem lançamentos dependentes, detalhes, metadados de anexos e tags no banco;
- caminhos de blobs removidos por cascata entram em `attachment_deletion_queue` e são drenados pela API de Storage depois do commit, com retry seguro.

Os campos de nome/categoria/carteira no grupo são defaults da série. Os campos equivalentes em `transactions` são overrides por ocorrência. A view `effective_transactions` resolve isso com `coalesce(transaction.override, transaction_group.default)` e evita uma terceira cópia.

## Segurança familiar

Não existe escrita direta em `families`, `family_members` ou `family_invites` para `authenticated`. As únicas operações aceitas são:

- `create_family`;
- `create_family_invite`;
- `accept_family_invite`;
- `cancel_family_invite`;
- `remove_family_member`.

O papel de um novo membro é sempre `member`, definido no PostgreSQL. O aceite exige convite pendente, não expirado, bloqueado com `FOR UPDATE`; o criador não pode aceitar o próprio convite. O dono é protegido por constraint deferred e precisa continuar membro ativo/admin. `member_count` é projeção mantida por trigger.

`get_current_family_context` retorna membros, convites visíveis ao admin e somente a projeção compartilhável das wishlists. As tabelas financeiras dos outros membros continuam protegidas por RLS e não são consultáveis diretamente. Mudanças compartilháveis incrementam `family_share_sync_state`; o Realtime transmite apenas essa revisão e cada cliente recarrega a projeção estreita.

## Rollout

1. Faça backup e rode as consultas de pré-validação abaixo.
2. Aplique migrations `005` a `014`, na ordem numérica.
3. Publique o frontend com protocolo incremental 2. Ele continua aceitando a resposta antiga da migration `007`.
4. Aplique as migrations `015` e `016`; clientes novos passam a receber somente o delta canônico, enquanto abas antigas continuam recebendo o snapshot compatível durante o rollout. A `016` ajusta as RPCs ao schema real do `pgcrypto` no Supabase.
5. Execute `supabase test db` no ambiente local/staging.
6. Compare contagens, saldos e faturas por usuário antes/depois.
7. Monitore conflitos e `finance_change_log` durante o rollout.
8. Atualizações Realtime/cross-tab usam `load_finance_changes(since_revision, revision_limit)`; cada resposta cobre de `since_revision` até a revisão atual (`revision_limit` é ignorado), porque linhas e tombstones guardam só a última versão e uma página cortada no meio não reconstruiria upserts sobrescritos nem exclusões desfeitas. Boot inicial, conflitos e qualquer lacuna (`requires_full_reload`) usam o snapshot atômico como fallback seguro.

A migration `015` também troca projeções linha a linha por lotes e move a fila pendente do `localStorage` para IndexedDB.

Pré-validação recomendada:

```sql
select user_id, count(*) from family_members where status = 'active' group by user_id having count(*) > 1;
select user_id, credit_card_id, cycle_key, count(*) from credit_card_invoices group by 1, 2, 3 having count(*) > 1;
select user_id, group_id, installment_number, count(*) from transactions where installment_number is not null group by 1, 2, 3 having count(*) > 1;
select user_id, transaction_id, wallet_id, count(*) from ledger_entries where transaction_id is not null group by 1, 2, 3 having count(*) > 1;
select user_id, count(*) from beneficiaries where is_self_profile group by 1 having count(*) > 1;
select user_id, id from transactions where amount <= 0;
select user_id, id, storage_path from transaction_attachments where storage_path not like user_id::text || '/%';
select i.user_id, i.id, i.total_amount, sum(abs(t.amount)) filter (where t.status = 'paid') as legacy_payment_total
  from credit_card_invoices i join transactions t
    on t.user_id = i.user_id and split_part(t.notes, '|', 2) = i.id
 where t.notes like '[prism-invoice-payment]|%|%'
 group by i.user_id, i.id, i.total_amount having sum(abs(t.amount)) filter (where t.status = 'paid') > i.total_amount;
```

Pagamentos legados que excedam o total não são descartados: a migration `010` mantém a transação/ledger, não cria o vínculo relacional excedente e permite conciliação manual posterior.

As constraints de transferências e estado de faturas foram criadas como `NOT VALID` para não bloquear o deploy por registros legados. Depois de corrigir os resultados abaixo, valide-as:

```sql
alter table transaction_groups validate constraint transaction_groups_transfer_wallets_check;
alter table credit_card_invoices validate constraint credit_card_invoices_paid_state_check;
alter table transactions validate constraint transactions_amount_positive_check;
alter table transaction_attachments validate constraint transaction_attachments_owner_path_check;
```

## Testes

Os testes TypeScript cobrem geração/aplicação de deltas, merges concorrentes, liquidação de faturas e permanent delete. `test:migrations` sobe PostgreSQL embarcado e executa todas as migrations e cenários de RLS, convite, CAS, projeções, cascatas, tombstones, anexos e fallback. A suíte pgTAP em `supabase/tests` pode ser executada adicionalmente no Supabase local/staging.

```bash
npm test
npm run test:migrations
npm run typecheck
npm run lint
npm run build
supabase test db
```

## Importação de extrato (migration `057`)

A importação não passa pela fila de sync: o app chama RPCs próprias, e o Postgres decide o que já entrou.

- **Identidade.** `finance_import_rows` guarda a impressão digital da linha (carteira, data, valor com sinal, descrição sem acento, sem diferença de maiúsculas e com espaços simples) e a ocorrência dela dentro do arquivo. `(user_id, fingerprint, occurrence)` é a chave primária. Duas compras iguais no mesmo dia são as ocorrências 1 e 2, e um arquivo sobreposto volta a numerá-las igual.
- **Regra única.** `classify_statement_rows` roda na prévia (`preview_statement_import`) e na gravação (`import_statement`). O frontend não repete a regra. Os testes dela estão em `src/supabase/finance/statementImportRules.test.ts`, e os de gravação em `supabase/tests/statement-import-runtime.mjs`.
- **Atomicidade.** `import_statement` trava a revisão, classifica, grava pela `apply_finance_changes` e registra o lote na mesma transação. Revisão diferente da prévia devolve `FINANCE_REVISION_CONFLICT`, e o usuário confere de novo. Se nada é novo, não há lote nem revisão.

| Situação da linha | O que acontece |
| --- | --- |
| `new` | Entra. |
| `imported` | Nunca entra de novo, mesmo que a transação tenha sido editada. |
| `possible_duplicate` | Há uma transação sem impressão digital na mesma carteira, com o mesmo valor e a até 3 dias. Fica de fora, a não ser que o usuário marque. Cada transação existente segura uma linha só. |
| `deleted` | Foi importada e o usuário apagou. Fica de fora, a não ser que o usuário marque. |

**Desfazer** (`undo_statement_import`) apaga o que o lote criou e continua intacto, com tombstones, e mantém o que foi editado. "Editado" compara o conteúdo (valor, data, status, título, notas, categoria, beneficiário, carteira, tags, anotação, anexos, meta, vínculo de equipe), não a `version`, que também sobe quando nada muda. As linhas mantidas seguem registradas e não duplicam ao reimportar; todas as outras são liberadas, inclusive as que o usuário já tinha apagado.

**Sem conexão** a importação e o desfazer são bloqueados, e também enquanto houver escrita na fila. A fila guarda um snapshot de destino; enviar uma importação por ela tiraria do banco a decisão sobre o que já entrou. Se a resposta se perder depois do commit, conferir o mesmo arquivo mostra as linhas como já importadas.

**Equipe:** as quatro RPCs aceitam `target_team_id` e passam por `run_as_team_finance_owner`. `viewer` só lista.

**Faturas:** `source = 'credit_card_invoice'` e `credit_card_id` já existem no lote, e a impressão digital recebe o destino como texto (`credit_card:<id>`). A importação de faturas ainda não usa nada disso.

Limites conhecidos: se o banco mudar a descrição de um lançamento entre dois extratos, a linha conta como nova; e um arquivo que traga só a segunda de duas compras idênticas do mesmo dia a numera como 1, que já existe.

**Deploy:** aplique a `057` antes de publicar o frontend. O frontend anterior continua funcionando com ela.

## Finanças de equipe

As finanças da equipe usam as mesmas tabelas das pessoais. A coluna `user_id` significa "dono do livro": um usuário ou uma equipe (`teams.id`). `finance_owners` substitui a FK para `auth.users` (migration `034`), então apagar a conta ou a equipe remove o livro em cascata, e FKs compostas, ledger, faturas e saldos continuam valendo sem regra duplicada.

- `load_team_finance_snapshot(team_id)` e `load_team_finance_changes(team_id, …)`: qualquer papel da equipe.
- `apply_team_finance_changes(team_id, expected_revision, changes, client_id)`: `owner`, `admin`, `member`; `viewer` recebe `TEAM_FINANCE_FORBIDDEN`.
- As três chamam as RPCs pessoais com `request.jwt.claim.sub` apontando para a equipe, localmente na transação, e restauram a identidade antes de retornar.
- Membros leem `finance_sync_state` da equipe para o Realtime; as demais tabelas da equipe só são lidas pelas RPCs.

### Despesas da equipe (migration `035`)

O livro próprio da equipe acima fica para contas, cartões, orçamento e categorias da equipe (fase seguinte). No MVP a equipe não tem dinheiro próprio: toda despesa é paga pelo cartão ou carteira **pessoal** de um membro.

- O vínculo vive no próprio grupo pessoal, em `transaction_groups.team_expense`. O lado pessoal (saldo/fatura) e o da equipe saem da mesma linha, gravados atomicamente pela `apply_finance_changes`, sem cópia.
  - Despesa: `{"kind":"expense","teamId","mode":"equal|percent|fixed|team","shares":[{"memberId","value"}]}`.
  - Acerto recebido: `{"kind":"settlement","teamId","fromMemberId"}` numa receita do credor. Entra no saldo, mas não conta como receita (`systemKind = "team_settlement"`, fora de `calculateFinanceSummary` e dos relatórios).
- O trigger `validate_team_expense` exige que pagador e membros da divisão sejam da equipe, que `percent` some 100, que `fixed` some o `total_amount` e que `team` não tenha partes. Ele só valida quando o vínculo, o total ou o tipo mudam.
- `get_team_expenses(team_id)` é a única leitura da equipe. Devolve a projeção estreita (título, valor, data, status, pagador, divisão por ocorrência) e os saldos líquidos por membro, calculados no Postgres. Nunca devolve carteira, cartão, saldo, limite, fechamento ou vencimento. Quem já acertou a parte de cada despesa é só apresentação (`buildTeamShareStatus`): os acertos de um devedor a um credor quitam as partes mais antigas primeiro.
- Exclusão: o pagador apaga a transação pessoal (some dos dois lados). Outro membro chama `remove_team_expense`, que grava em `team_expense_exclusions` e não toca no livro do pagador.
- Receita da equipe (migration `041`): `team_expense.kind = "income"` numa receita pessoal de quem recebeu, com a mesma divisão. Os saldos se invertem: quem recebeu deve a parte de cada membro até confirmar o repasse (`paidAt` na parte).
