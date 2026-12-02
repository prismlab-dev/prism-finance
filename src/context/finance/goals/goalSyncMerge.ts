import type { SupabaseFinanceData } from "../../../supabase/finance";
import type { StoredTransaction, TransactionDraft, TransactionGroup } from "../domainTypes";
import { createLedgerEntriesForPaidTransaction, resolveTransactionDestinationWalletId, resolveTransactionSourceWalletId } from "../financeCore";
import { roundToCents } from "../helpers";
import { createTransactionSnapshot } from "../transactionCreation/createTransactionSnapshot";
import { goalRefundId } from "./goalCompletion";

interface GoalMergeParams {
    merged: SupabaseFinanceData;
    baseData: SupabaseFinanceData;
    remoteData: SupabaseFinanceData;
    targetData: SupabaseFinanceData;
}

/**
 * Rebaseia o que é de metas sobre o snapshot do servidor: uma conclusão local
 * perde para a do servidor, a transferência da conclusão segue o saldo atual
 * confirmado da meta (criada se faltar), uma meta excluída no servidor leva a
 * compra local junto e marcações locais inválidas no servidor são removidas.
 */
export function reconcileGoalMerge({ merged, baseData, remoteData, targetData }: GoalMergeParams): SupabaseFinanceData {
    const remoteGoals = new Map(remoteData.wishItems.map((item) => [item.id, item]));
    const groupsById = new Map(merged.transactionGroups.map((item) => [item.id, item]));
    const dropped = new Set<string>();
    const resized = new Map<string, number>();
    let wishItems = merged.wishItems;

    const refunds: TransactionDraft[] = [];

    for (const local of targetData.wishItems) {
        const before = baseData.wishItems.find((item) => item.id === local.id);
        if (local.status !== "completed" || !local.completionTransactionId || before?.status === "completed") continue;
        const expenseId = local.completionTransactionId;
        const transfer = targetData.transactions.find((item) => item.id === goalRefundId(expenseId));
        const remote = remoteGoals.get(local.id);
        if (before && !remote) {
            // Exclusão confirmada vence: a compra local era da meta que não existe mais.
            dropped.add(expenseId);
            if (transfer) dropped.add(transfer.id);
            wishItems = wishItems.filter((item) => item.id !== local.id);
            continue;
        }
        if (remote?.status === "completed" && remote.completionTransactionId !== expenseId) {
            dropped.add(expenseId);
            if (transfer) dropped.add(transfer.id);
            wishItems = wishItems.map((item) => (item.id === remote.id ? remote : item));
            continue;
        }
        const balance = remoteData.goalBalances.find((item) => item.goalId === local.id)?.balance ?? 0;
        const amount = roundToCents(Math.min(local.paidAmount ?? 0, balance));
        if (transfer) {
            if (amount <= 0) dropped.add(transfer.id);
            else if (amount !== transfer.amount) resized.set(transfer.id, amount);
            continue;
        }
        // Sem devolução local (saldo local zerado): cria pela projeção confirmada desta revisão.
        const expense = targetData.transactions.find((item) => item.id === expenseId);
        const destinationWalletId = expense ? resolveTransactionSourceWalletId(expense, groupsById.get(expense.groupId)) : null;
        if (amount <= 0 || !local.walletId || !expense || !destinationWalletId || destinationWalletId === local.walletId) continue;
        refunds.push({
            id: goalRefundId(expenseId), type: "transfer", amount, date: expense.scheduledDate, walletId: local.walletId, destinationWalletId,
            description: local.description, status: "paid", goalId: local.id,
        });
    }

    const transactions = merged.transactions.flatMap((transaction): StoredTransaction[] => {
        if (dropped.has(transaction.id)) return [];
        const amount = resized.get(transaction.id);
        const next = amount === undefined ? transaction : { ...transaction, amount };
        return [clearStaleGoal(next, groupsById.get(next.groupId), wishItems, remoteData)];
    });
    const usedGroupIds = new Set(transactions.map((item) => item.groupId));
    const droppedGroupIds = new Set(merged.transactions.filter((item) => dropped.has(item.id)).map((item) => item.groupId));
    const transactionGroups = merged.transactionGroups.flatMap((group): TransactionGroup[] => {
        if (droppedGroupIds.has(group.id) && !usedGroupIds.has(group.id)) return [];
        const resizedTransaction = transactions.find((item) => item.groupId === group.id && resized.has(item.id));
        return [resizedTransaction ? { ...group, totalAmount: resizedTransaction.amount } : group];
    });
    const touched = new Set([...dropped, ...resized.keys()]);
    const ledgerEntries = merged.ledgerEntries.filter((entry) => !entry.transactionId || !touched.has(entry.transactionId));
    for (const transaction of transactions) {
        if (!resized.has(transaction.id)) continue;
        const group = transactionGroups.find((item) => item.id === transaction.groupId);
        if (group) ledgerEntries.push(...createLedgerEntriesForPaidTransaction(transaction, group));
    }
    const result: SupabaseFinanceData = {
        ...merged, wishItems, transactions, transactionGroups, ledgerEntries,
        transactionTags: merged.transactionTags.filter((link) => !dropped.has(link.transactionId)),
    };
    return refunds.reduce((data, draft) => ({ ...data, ...createTransactionSnapshot(data, draft, { now: new Date().toISOString() }) }), result);
}

/** O banco rejeitaria o lote inteiro: a meta sumiu, foi concluída ou não toca mais a carteira. */
function clearStaleGoal(
    transaction: StoredTransaction,
    group: TransactionGroup | undefined,
    wishItems: SupabaseFinanceData["wishItems"],
    remoteData: SupabaseFinanceData,
): StoredTransaction {
    if (!transaction.goalId || !group) return transaction;
    const remoteTransaction = remoteData.transactions.find((item) => item.id === transaction.id);
    if ((remoteTransaction?.goalId ?? null) === transaction.goalId) return transaction;
    const goal = wishItems.find((item) => item.id === transaction.goalId);
    const remoteGoal = remoteData.wishItems.find((item) => item.id === transaction.goalId);
    const touchesWallet = goal?.walletId != null && (goal.walletId === resolveTransactionSourceWalletId(transaction, group)
        || goal.walletId === resolveTransactionDestinationWalletId(transaction, group));
    return touchesWallet && remoteGoal?.status !== "completed" ? transaction : { ...transaction, goalId: null };
}
