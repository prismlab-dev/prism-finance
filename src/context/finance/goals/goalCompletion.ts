import type { FinanceSnapshot, WishItem } from "../domainTypes";
import { createId, roundToCents } from "../helpers";
import { createTransactionSnapshot } from "../transactionCreation/createTransactionSnapshot";

export type GoalPayment = { kind: "wallet"; walletId: string } | { kind: "creditCard"; creditCardId: string };

interface GoalCompletionInput {
    snapshot: FinanceSnapshot;
    goal: WishItem;
    paidAmount: number;
    payment: GoalPayment;
    date: string;
    now: string;
    userId?: string | null;
    displayName?: string;
}

/**
 * Registra a compra da meta e a marca como concluída num único snapshot.
 * Concluir libera as reservas em todas as carteiras (o banco só conta metas ativas);
 * a despesa fica ligada à meta por `completionTransactionId`.
 */
export function buildGoalCompletion(input: GoalCompletionInput): FinanceSnapshot {
    const { goal, payment, date, now } = input;
    const paidAmount = roundToCents(input.paidAmount);
    if (!(paidAmount > 0)) throw new Error("Informe o valor pago.");
    const expenseId = createId("tx");
    const snapshot = createTransactionSnapshot(input.snapshot, {
        id: expenseId, type: "expense", amount: paidAmount, date, description: goal.description,
        categoryId: goal.categoryId || null,
        ...(payment.kind === "wallet"
            ? { walletId: payment.walletId, status: "paid" as const }
            : { paymentMethod: "credit_card" as const, creditCardId: payment.creditCardId, status: "pending" as const }),
    }, { now, userId: input.userId, displayName: input.displayName, deferInvoiceMutationValidation: true });

    const completed: WishItem = { ...goal, status: "completed", paidAmount, completedAt: now, completionTransactionId: expenseId };
    return { ...snapshot, wishItems: snapshot.wishItems.map((item) => (item.id === goal.id ? completed : item)) };
}

/** Meta ligada à transação: a marcada nela (dados antigos) ou a meta que ela concluiu. */
export function goalIdOfTransaction(transaction: { id: string; goalId?: string | null }, goals: readonly WishItem[]): string | null {
    return transaction.goalId ?? goals.find((goal) => goal.completionTransactionId === transaction.id)?.id ?? null;
}
