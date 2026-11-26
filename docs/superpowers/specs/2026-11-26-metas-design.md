# Metas — design

Data: 2026-11-26 · Status: aguardando aprovação

## Intenção

Uma página **Metas** (ícone `Goal` do Lucide) **substitui a Lista de desejos**. O usuário cadastra o que quer (carro, viagem, tênis), o preço e o mês em que quer comprar. O Silus calcula quanto guardar por mês, acompanha o dinheiro **de verdade** guardado numa carteira e diz se a meta cabe no orçamento, sugerindo cortes quando não cabe.

A lista de desejos hoje só guarda o "quero isto". O mês vem do Planejamento e não existe a noção de dinheiro reservado. O objetivo é juntar desejo, data, dinheiro guardado e viabilidade num lugar só.

## Objetivos

- A meta tem valor, mês alvo (opcional), carteira (opcional), prioridade, categoria, link e imagem.
- O progresso vem de transações reais, nunca de um número digitado.
- Várias metas podem dividir a mesma carteira.
- Cálculo do valor mensal necessário e da viabilidade, com sugestões de corte.
- Concluir a meta registra a compra real e a meta vai para o histórico.

## Não objetivos

- Rendimento ou juros projetados.
- Metas compartilhadas entre membros da família: as metas de outra pessoa só podem ser vistas.
- Limites de gasto impostos (a viabilidade só sugere).

## Antiobjetivos

- Um saldo de meta que diverge do saldo real da carteira.
- Regras de dinheiro calculadas no cliente (viola o modelo de `docs/finance-persistence.md`).
- Perder itens da lista de desejos na migração.

## Abordagens consideradas

- **A. Marca na transação + projeção derivada no banco (escolhida).** `transactions.goal_id` opcional. Progresso, livre e deduções automáticas são recalculados no Postgres a cada escrita, como `wallets.balance`. Correções posteriores refazem tudo sozinhas.
- **B. Tabela de movimentos de alocação gravados.** Histórico explícito e notificação simples, mas as deduções ficam congeladas e exigem estorno. Mais chance de divergir. Descartada.
- **C. Cálculo no cliente.** Proibido pelo modelo de persistência. Descartada.

## Modelo de dados

- **`goals`** substitui `wish_items` (migração renomeia ou copia, **mantendo os ids**). Campos novos:
  - `target_month` (date, opcional)
  - `wallet_id` (FK composta com user, opcional)
  - `status` (`active` | `completed`)
  - `completed_at`, `paid_amount`, `completion_transaction_id`
  - `counts_in_header` (boolean, opcional: nulo = segue o padrão do usuário)
- **`transactions.goal_id`** (FK composta, opcional): só é válida em transações que entram ou saem da carteira da meta. No `effective_transactions`, segue a regra de override já existente (sem uma terceira cópia).
- **Projeção `goal_balances`** (recalculada server-side, cliente não escreve), por meta:
  - `tagged_net` = entradas marcadas − saídas marcadas
  - `auto_deducted` = dedução automática alocada a esta meta
  - `balance` = `tagged_net − auto_deducted`, mínimo 0
- **Livre da carteira** = saldo da carteira − Σ `tagged_net` das metas ativas dela.
  - Se ficar negativo, o déficit é distribuído entre as metas ativas da carteira conforme a regra do usuário e vira `auto_deducted`.
- **Preferências do usuário** (`goal_settings`, uma linha por usuário):
  - `deduction_rule`: `lowest_priority_first` (padrão) | `proportional` | `fixed_goal`
  - `deduction_goal_id` (quando a regra é `fixed_goal`)
  - `header_balance_mode`: `free_only` | `total` (padrão: `total`, para não mudar o número que o usuário já vê)
- O RPC `apply_finance_changes` aceita upserts de `goals`, `goal_settings` e `transactions.goal_id`, e **rejeita** escrita em `goal_balances`. A projeção é atualizada na mesma transação.
- `load_finance_snapshot` e `load_finance_changes` passam a incluir `goals`, `goal_balances` e `goal_settings`.

## Comportamento

### Guardar dinheiro
Uma transferência normal para a carteira da meta, com "Meta" escolhida no formulário de transação (campo novo e opcional, visível quando a carteira de destino ou de origem tem metas). Despesas e receitas nessa carteira também aceitam a marca.

### Dedução automática
Quando uma saída sem marca deixa o livre negativo, o banco deduz das metas conforme `deduction_rule`.
- A notificação (no `HeaderNotifications` existente) compara as `goal_balances` antes e depois de cada revisão recebida e mostra "R$ 300 saíram de Viagem Japão: uma saída da Caixinha passou do saldo livre", com a ação "marcar a saída".
- Se depois o usuário marcar a saída com uma meta, a dedução é recalculada e some.

### Saldo do header
- `header_balance_mode = free_only`: o saldo atual exclui o dinheiro das metas.
- Cada meta pode sobrescrever com `counts_in_header`.

### Valor mensal e viabilidade
- `mensal = (valor − balance) / meses até target_month` (mínimo 1 mês). Sem data, não há cálculo.
- **Sobra média** = receitas − despesas dos últimos 3 meses fechados, menos o mensal das outras metas ativas.
- Se `mensal > sobra`, aparece um aviso com até 3 sugestões, nesta ordem:
  1. Orçamentos (`PlanningBudget`) que passaram do teto em algum dos últimos 3 meses, com o excesso médio.
  2. Categorias de despesa com gasto acima da média própria dos últimos 6 meses.
  3. A data mais próxima em que a meta cabe na sobra atual, sem cortes.
- Esse cálculo é só informativo, então fica no cliente (é derivado de dados já carregados, não define saldo).

### Concluir
O formulário pede o valor pago e a forma de pagamento.
- **Carteira X:** cria a despesa em X, com ícone 🎯 e `goal_id`. Se X for a carteira da meta, a despesa marcada consome a meta. Se não, também cria uma transferência marcada da carteira da meta para X, no valor `min(pago, balance)`.
- **Cartão:** cria o gasto na fatura, com ícone 🎯. O dinheiro da meta é devolvido (transferência marcada) para a carteira normal do usuário, escolhida no formulário e sugerindo a principal. A fatura segue o fluxo normal.
- **Pago < guardado:** a sobra volta para o livre (`tagged_net` zera, porque a meta concluída sai do cálculo).
- **Pago > guardado:** a diferença sai normalmente da carteira ou do cartão.
- A meta vira `completed` e aparece no histórico com visual diferente das ativas.
- Tudo isso vai num único `apply_finance_changes`.

## UI

- **Rota `/metas` e `/goals`.** `/wishlist` e `/lista-de-desejos` redirecionam. O item de navegação troca de "Lista de desejos" para "Metas", com o ícone `Goal`.
- **Página orquestradora** em `src/components/pages/goals/`, reaproveitando `wishlist/` (card, menu de contexto, abas da família, busca e ordenação).
- **Seções:**
  - Carteiras com metas (saldo, metas como barras, livre e aviso de livre negativo)
  - Metas sem carteira (desejos)
  - Histórico de concluídas
- **Card da meta:** valor guardado / alvo, barra, mês alvo, mensal necessário, aviso de viabilidade expansível e ações (guardar, concluir, editar, interruptor do header).
- **Configurações:** nova aba "Metas" em Settings, com a regra de dedução e o modo do saldo do header.
- **Mobile:** `MobileWishlist` vira a versão mobile de Metas.
- **Formulário de transação:** campo "Meta" opcional.
- **Listas de transações:** ícone 🎯 com link para a meta.
- Usar os inputs customizados do projeto, nunca os nativos.

## Migração

- Os itens de `wish_items` viram `goals` ativas, sem carteira e sem data.
- `planning.wishlistSelections`: o menor `monthKey` ≥ mês atual de cada item vira `target_month`.
  - **Chamada minha:** a seção de desejos do Planejamento passa a ler `goals.target_month`, e as seleções antigas são removidas depois da migração.
- Migração nova numerada, validada com `npm run test:migrations`.

## Restrições

- Nunca editar migrações já aplicadas.
- FKs compostas por usuário.
- Tipagem estrita.
- Textos em pt-BR.
- Layout responsivo.
- Lógica de domínio fora de `src/supabase/finance/` e dos componentes.

## Fica a cargo de quem implementar

- O SQL exato da projeção e da distribuição proporcional (arredondamento em centavos: o resto vai para a meta de maior saldo).
- Como a família vê as metas (reaproveitar o mesmo mecanismo que a wishlist usa hoje em `familyService`).
- Os textos finais e o visual exato dos cards e do histórico.
