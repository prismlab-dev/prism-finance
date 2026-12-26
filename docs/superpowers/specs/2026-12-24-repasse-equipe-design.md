# Repasse de equipe no espaço pessoal

Status: aguardando aprovação.

## Intenção
Receita e despesa pessoais mostram só a parte de quem registra; o resto é dinheiro
passando pela carteira. Hoje uma receita de equipe de 420 vira receita 420 + despesa 280.

## O que muda
- Aba de transferência: a equipe pode ser origem ou destino (equipe/membro), sem carteira fictícia.
- Entrada (Prism Labs → carteira): gravada como a receita de equipe atual, com a divisão.
- Repasse (carteira → membro) e reembolso (membro → carteira): novo `teamExpense.kind = "repayment"`,
  com `teamId` e `memberId`. Fica fora de receitas e despesas e aparece como transferência.
- Totais e relatórios contam só a própria parte das entradas divididas (receita e despesa).
  Modo "100% da equipe" continua como hoje.
- Saldo da carteira, extrato e saldos entre membros não mudam. Quitação continua sendo `paidAt`.

## Dados já lançados
- Receitas e despesas divididas passam a contar só a parte, sem alteração de dados.
- Repasses e reembolsos antigos são convertidos por migração quando o beneficiário é a equipe e a
  descrição ou anotação começa com "Repasse para" / "Reembolso de" (texto preenchido pelo app).
  Os ligados a um aviso de pagamento (`payment_transaction_id`) também.
  Lançamentos com esse texto editado ficam como estão.

## Fora de escopo
Caixa próprio da equipe; transferência sem carteira no banco; mudanças no ledger.

## Abordagens
1. **Novo `kind` sobre receita/despesa, exibido como transferência (escolhida):** migração pequena
   no validador, ledger intacto, conversão dos antigos é só preencher um campo.
2. Transferência real sem carteira de destino: muda constraint e projeção do ledger, e os antigos
   precisariam trocar de tipo.
3. Carteiras fictícias por pessoa: quase sem código, mas polui o app e a receita continua cheia.

## A cargo de quem implementar
Layout do seletor de origem/destino, texto da lista ("sua parte") e onde centralizar o cálculo da parte.
