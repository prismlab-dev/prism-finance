import type { SupabaseFinanceData } from "../../../supabase/finance";
import type { GoalMovement, TransactionGroup, WishItem } from "../domainTypes";

interface GoalMergeParams {
    merged: SupabaseFinanceData;
    baseData: SupabaseFinanceData;
    remoteData: SupabaseFinanceData;
    targetData: SupabaseFinanceData;
}

/**
 * Rebaseia o que é de metas sobre o snapshot do servidor: uma conclusão local
 * perde para a do servidor, uma meta excluída no servidor leva a compra local
 * junto e os movimentos locais se somam aos confirmados (em vez de um lado
 * apagar o do outro).
 */
export function reconcileGoalMerge({ merged, baseData, remoteData, targetData }: GoalMergeParams): SupabaseFinanceData {
    const remoteGoals = new Map(remoteData.wishItems.map((item) => [item.id, item]));
    const dropped = new Set<string>();
    let wishItems = merged.wishItems.map((item) => withMergedMovements(item, baseData, remoteGoals.get(item.id), targetData));

    for (const local of targetData.wishItems) {
        const before = baseData.wishItems.find((item) => item.id === local.id);
        if (local.status !== "completed" || !local.completionTransactionId || before?.status === "completed") continue;
        const remote = remoteGoals.get(local.id);
        if (before && !remote) {
            // Exclusão confirmada vence: a compra local era da meta que não existe mais.
            dropped.add(local.completionTransactionId);
            wishItems = wishItems.filter((item) => item.id !== local.id);
        } else if (remote?.status === "completed" && remote.completionTransactionId !== local.completionTransactionId) {
            dropped.add(local.completionTransactionId);
            wishItems = wishItems.map((item) => (item.id === remote.id ? remote : item));
        }
    }
    if (dropped.size === 0) return { ...merged, wishItems };

    const transactions = merged.transactions.filter((item) => !dropped.has(item.id));
    const usedGroupIds = new Set(transactions.map((item) => item.groupId));
    const droppedGroupIds = new Set(merged.transactions.filter((item) => dropped.has(item.id)).map((item) => item.groupId));
    return {
        ...merged, wishItems, transactions,
        transactionGroups: merged.transactionGroups.filter((group: TransactionGroup) => !droppedGroupIds.has(group.id) || usedGroupIds.has(group.id)),
        ledgerEntries: merged.ledgerEntries.filter((entry) => !entry.transactionId || !dropped.has(entry.transactionId)),
        transactionTags: merged.transactionTags.filter((link) => !dropped.has(link.transactionId)),
    };
}

/** Confirmados no servidor, menos os removidos aqui, mais os criados aqui. */
function withMergedMovements(item: WishItem, baseData: SupabaseFinanceData, remote: WishItem | undefined, targetData: SupabaseFinanceData): WishItem {
    if (!remote) return item;
    const baseIds = new Set(baseData.wishItems.find((goal) => goal.id === item.id)?.movements.map((movement) => movement.id) ?? []);
    const local = targetData.wishItems.find((goal) => goal.id === item.id)?.movements ?? [];
    const localIds = new Set(local.map((movement) => movement.id));
    const remoteIds = new Set(remote.movements.map((movement) => movement.id));
    const movements: GoalMovement[] = [
        ...remote.movements.filter((movement) => localIds.has(movement.id) || !baseIds.has(movement.id)),
        ...local.filter((movement) => !baseIds.has(movement.id) && !remoteIds.has(movement.id)),
    ];
    return { ...item, movements };
}
