import type { FinanceTombstone, SupabaseFinanceData } from "../../supabase/finance";

const TOMBSTONED_COLLECTIONS = {
    wallets: "wallet",
    creditCards: "credit_card",
    creditCardInvoices: "credit_card_invoice",
    transactionGroups: "transaction_group",
    transactions: "transaction",
    beneficiaries: "beneficiary",
    categories: "category",
    tags: "tag",
    wishItems: "wish_item",
} as const;

/**
 * A local create whose ID was deleted after the base revision already committed:
 * its response was lost and another device deleted it since. Replaying the upsert
 * would supersede the tombstone and resurrect the entity, so the deletion wins.
 */
export function dropCreatesDeletedSinceBase(params: {
    baseData: SupabaseFinanceData;
    targetData: SupabaseFinanceData;
    tombstones: FinanceTombstone[];
    baseRevision: number;
}): SupabaseFinanceData {
    const deleted = new Set(params.tombstones
        .filter((row) => Number(row.version) > params.baseRevision)
        .map((row) => `${row.entity_type}:${row.entity_id}`));
    if (deleted.size === 0) return params.targetData;

    const target: SupabaseFinanceData = { ...params.targetData };
    for (const [key, entityType] of Object.entries(TOMBSTONED_COLLECTIONS) as Array<[keyof typeof TOMBSTONED_COLLECTIONS, string]>) {
        const baseIds = new Set(params.baseData[key].map((item) => item.id));
        // The cast keeps each collection's own element type; filter never changes it.
        (target[key] as Array<{ id: string }>) = target[key].filter((item) => baseIds.has(item.id) || !deleted.has(`${entityType}:${item.id}`));
    }
    return target;
}

/**
 * Wallets deleted remotely may still be referenced by rows created on this device.
 * The foreign keys would reject the whole batch (23503), so the rows lose the
 * reference instead: an expense or income stays without a wallet for the user to
 * reassign, and a transfer, which needs both wallets, follows the server cascade.
 */
export function dropDanglingWalletReferences(data: SupabaseFinanceData): SupabaseFinanceData {
    const walletIds = new Set(data.wallets.map((wallet) => wallet.id));
    const live = (id: string | null) => (id && walletIds.has(id) ? id : null);
    const isDangling = (id: string | null) => Boolean(id) && !walletIds.has(id!);

    const removedGroupIds = new Set(data.transactionGroups
        .filter((group) => group.type === "transfer" && (isDangling(group.sourceWalletId) || isDangling(group.destinationWalletId)))
        .map((group) => group.id));
    const transactions = data.transactions.filter((item) => !removedGroupIds.has(item.groupId));
    const transactionIds = new Set(transactions.map((item) => item.id));

    return {
        ...data,
        transactionGroups: data.transactionGroups
            .filter((group) => !removedGroupIds.has(group.id))
            .map((group) => (isDangling(group.sourceWalletId) || isDangling(group.destinationWalletId)
                ? { ...group, sourceWalletId: live(group.sourceWalletId), destinationWalletId: live(group.destinationWalletId) }
                : group)),
        transactions: transactions.map((item) => (isDangling(item.sourceWalletId) || isDangling(item.destinationWalletId)
            ? { ...item, sourceWalletId: live(item.sourceWalletId), destinationWalletId: live(item.destinationWalletId) }
            : item)),
        transactionTags: data.transactionTags.filter((link) => transactionIds.has(link.transactionId)),
        ledgerEntries: data.ledgerEntries.filter((entry) => walletIds.has(entry.walletId) && (!entry.transactionId || transactionIds.has(entry.transactionId))),
        creditCards: data.creditCards.map((card) => (isDangling(card.bankWalletId) ? { ...card, bankWalletId: null } : card)),
        favoriteWalletId: live(data.favoriteWalletId),
    };
}
