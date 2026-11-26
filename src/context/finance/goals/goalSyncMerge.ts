import type { SupabaseFinanceData } from "../../../supabase/finance";
import type { StoredTransaction, TransactionGroup } from "../domainTypes";
import { createLedgerEntriesForPaidTransaction, resolveTransactionDestinationWalletId, resolveTransactionSourceWalletId } from "../financeCore";
import { roundToCents } from "../helpers";

interface GoalMergeParams {
    merged: SupabaseFinanceData;
    baseData: SupabaseFinanceData;
    remoteData: SupabaseFinanceData;
    targetData: SupabaseFinanceData;
}

/**
 * Rebaseia o que é de metas sobre o snapshot do servidor: uma conclusão local
 * perde para a do servidor, a transferência da conclusão segue o saldo atual
 * da meta e marcações locais inválidas no servidor são removidas.
 */
export function reconcileGoalMerge({ merged, baseData, remoteData, targetData }: GoalMergeParams): SupabaseFinanceData {
    const baseTransactionIds = new Set(baseData.transactions.map((item) => item.id));
    const remoteGoals = new Map(remoteData.wishItems.map((item) => [item.id, item]));
    const groupsById = new Map(merged.transactionGroups.map((item) => [item.id, item]));
    const dropped = new Set<string>();
    const resized = new Map<string, number>();
    let wishItems = merged.wishItems;

    for (const local of targetData.wishItems) {
        const before = baseData.wishItems.find((item) => item.id === local.id);
        if (local.status !== "completed" || !local.completionTransactionId || before?.status === "completed") continue;
        const transfer = targetData.transactions.find((item) => !baseTransactionIds.has(item.id) && item.goalId === local.id
            && groupsById.get(item.groupId)?.type === "transfer");
        const remote = remoteGoals.get(local.id);
        if (remote?.status === "completed" && remote.completionTransactionId !== local.completionTransactionId) {
            dropped.add(local.completionTransactionId);
            if (transfer) dropped.add(transfer.id);
            wishItems = wishItems.map((item) => (item.id === remote.id ? remote : item));
            continue;
        }
        if (!transfer) continue;
        const balance = remoteData.goalBalances.find((item) => item.goalId === local.id)?.balance ?? 0;
        const amount = roundToCents(Math.min(local.paidAmount ?? 0, balance));
        if (amount <= 0) dropped.add(transfer.id);
        else if (amount !== transfer.amount) resized.set(transfer.id, amount);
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
    return {
        ...merged, wishItems, transactions, transactionGroups, ledgerEntries,
        transactionTags: merged.transactionTags.filter((link) => !dropped.has(link.transactionId)),
    };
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
