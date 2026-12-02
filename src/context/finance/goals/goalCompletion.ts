import type { FinanceSnapshot, WishItem } from "../domainTypes";
import { createId, roundToCents } from "../helpers";
import { createTransactionSnapshot } from "../transactionCreation/createTransactionSnapshot";

export type GoalPayment = { kind: "wallet"; walletId: string } | { kind: "creditCard"; creditCardId: string; refundWalletId: string };

interface GoalCompletionInput {
    snapshot: FinanceSnapshot;
    goal: WishItem;
    /** Saldo da meta vindo da projeção do banco (`GoalBalance.balance`). */
    balance: number;
    paidAmount: number;
    payment: GoalPayment;
    date: string;
    now: string;
    userId?: string | null;
    displayName?: string;
}

/**
 * Registra a compra da meta e a marca como concluída num único snapshot.
 * A despesa só leva `goalId` quando sai da própria carteira da meta (o banco rejeita
 * o contrário); fora dela, a transferência marcada devolve o guardado e a despesa
 * fica ligada por `completionTransactionId`.
 */
export function buildGoalCompletion(input: GoalCompletionInput): FinanceSnapshot {
    const { goal, payment, date, now } = input;
    const paidAmount = roundToCents(input.paidAmount);
    if (!(paidAmount > 0)) throw new Error("Informe o valor pago.");
    const options = { now, userId: input.userId, displayName: input.displayName, deferInvoiceMutationValidation: true };
    const paysFromGoalWallet = payment.kind === "wallet" && goal.walletId !== null && payment.walletId === goal.walletId;
    const destinationWalletId = payment.kind === "wallet" ? payment.walletId : payment.refundWalletId;
    const transferAmount = roundToCents(Math.min(paidAmount, input.balance));

    const expenseId = createId("tx");
    let snapshot = input.snapshot;
    // Devolver para a própria carteira da meta seria uma autotransferência:
    // o dinheiro já está lá e fica livre quando a meta é concluída.
    if (goal.walletId && destinationWalletId !== goal.walletId && transferAmount > 0) {
        snapshot = createTransactionSnapshot(snapshot, {
            id: goalRefundId(expenseId), type: "transfer", amount: transferAmount, date, walletId: goal.walletId, destinationWalletId,
            description: goal.description, status: "paid", goalId: goal.id,
        }, options);
    }
    snapshot = createTransactionSnapshot(snapshot, {
        id: expenseId, type: "expense", amount: paidAmount, date, description: goal.description,
        categoryId: goal.categoryId || null, goalId: paysFromGoalWallet ? goal.id : null,
        ...(payment.kind === "wallet"
            ? { walletId: payment.walletId, status: "paid" as const }
            : { paymentMethod: "credit_card" as const, creditCardId: payment.creditCardId, status: "pending" as const }),
    }, options);

    const completed: WishItem = { ...goal, status: "completed", paidAmount, completedAt: now, completionTransactionId: expenseId };
    return { ...snapshot, wishItems: snapshot.wishItems.map((item) => (item.id === goal.id ? completed : item)) };
}

/** A devolução nasce com o id da compra, para o merge achá-la sem confundir com aportes. */
export function goalRefundId(completionTransactionId: string): string {
    return `${completionTransactionId}-refund`;
}

/** Meta ligada à transação: a marcada nela ou a meta que ela concluiu (compra paga fora da carteira da meta). */
export function goalIdOfTransaction(transaction: { id: string; goalId?: string | null }, goals: readonly WishItem[]): string | null {
    return transaction.goalId ?? goals.find((goal) => goal.completionTransactionId === transaction.id)?.id ?? null;
}
