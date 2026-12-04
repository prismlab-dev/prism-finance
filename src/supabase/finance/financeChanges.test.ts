import { describe, expect, it } from "vitest";
import { createFinanceSnapshot, DEFAULT_PLANNING_STATE } from "../../context/financeTypes";
import type { StoredTransaction, TransactionGroup, Wallet, WishItem } from "../../context/financeTypes";
import type { SupabaseFinanceData } from "./financeService";
import { buildFinanceChangesPayload } from "./financeChanges";
import { applySupabaseFinanceChangesPage, type SupabaseFinanceChangesPage } from "./financeIncrementalService";
import { fromWishItemRow, toWishItemRow } from "./financeRowMappers";

const USER_ID = "00000000-0000-0000-0000-000000000001";

const goal: WishItem = {
    id: "goal-1", userId: USER_ID, value: 500, categoryId: "cat", priority: 1, description: "Viagem", link: null, imageUrl: null,
    isActive: true, createdAt: "2026-01-01T00:00:00.000Z", targetMonth: null, startMonth: null, status: "active",
    completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null, movements: [],
};

function goalPage(changes: Partial<SupabaseFinanceChangesPage["changes"]>): SupabaseFinanceChangesPage {
    return {
        from_revision: 1, until_revision: 2, current_revision: 2, has_more: false, requires_full_reload: false,
        changes: {
            preferences: null, wallets: [], credit_cards: [], beneficiaries: [], categories: [], tags: [], wish_items: [],
            transaction_groups: [], credit_card_invoices: [], transactions: [], ledger_entries: [], transaction_tags: [], tombstones: [],
            ...changes,
        },
    };
}

function emptyData(): SupabaseFinanceData {
    return {
        ...createFinanceSnapshot([], [], [], null, [], [], [], [], [], [], [], [], DEFAULT_PLANNING_STATE),
        favoriteWalletId: null,
    };
}

describe("buildFinanceChangesPayload", () => {
    it("sends only changed rows and explicit deletions", () => {
        const base = emptyData();
        base.tags = [
            { id: "unchanged", userId: "user", name: "Fixa", color: null, isActive: true, sortOrder: 0, createdAt: "2026-01-01T00:00:00.000Z" },
            { id: "removed", userId: "user", name: "Antiga", color: null, isActive: true, sortOrder: 1, createdAt: "2026-01-01T00:00:00.000Z" },
        ];
        const target = emptyData();
        target.tags = [
            base.tags[0],
            { id: "new", userId: "user", name: "Nova", color: "#fff", isActive: true, sortOrder: 2, createdAt: "2026-01-02T00:00:00.000Z" },
        ];

        const changes = buildFinanceChangesPayload("00000000-0000-0000-0000-000000000001", base, target);

        expect(changes.protocol_version).toBe(2);
        expect(changes.upserts.tags).toHaveLength(1);
        expect(changes.upserts.tags[0]).toMatchObject({ id: "new", name: "Nova" });
        expect(changes.deletes).toContainEqual({ entity_type: "tag", entity_id: "removed" });
    });

    it("does not send client-authored ledger projections", () => {
        const base = emptyData();
        const target = emptyData();
        target.ledgerEntries = [{
            id: "ledger-client",
            walletId: "wallet-1",
            transactionId: "transaction-1",
            invoiceId: null,
            amount: 10,
            balanceAfter: 10,
            description: "Client projection",
            createdAt: "2026-01-01T00:00:00.000Z",
        }];

        const changes = buildFinanceChangesPayload("00000000-0000-0000-0000-000000000001", base, target);

        expect(changes.upserts.ledger_entries).toEqual([]);

        base.ledgerEntries = target.ledgerEntries;
        target.ledgerEntries = [];
        const deletionAttempt = buildFinanceChangesPayload("00000000-0000-0000-0000-000000000001", base, target);
        expect(deletionAttempt.deletes).not.toContainEqual(expect.objectContaining({ entity_type: "ledger_entry" }));
    });

    it("leaves rows cascaded by a wallet deletion to the database", () => {
        const base = emptyData();
        base.wallets = [{ id: "removed" } as Wallet];
        base.transactionGroups = [
            { id: "wallet-group", sourceWalletId: "removed", destinationWalletId: null, creditCardId: null } as TransactionGroup,
            { id: "other-group", sourceWalletId: "kept", destinationWalletId: null, creditCardId: null } as TransactionGroup,
        ];
        base.transactions = [
            { id: "invoice-payment", groupId: "other-group", sourceWalletId: "removed", destinationWalletId: null, creditCardId: null } as StoredTransaction,
            { id: "wallet-group-item", groupId: "wallet-group", sourceWalletId: null, destinationWalletId: null, creditCardId: null } as StoredTransaction,
            { id: "unrelated", groupId: "other-group", sourceWalletId: "kept", destinationWalletId: null, creditCardId: null } as StoredTransaction,
        ];

        const changes = buildFinanceChangesPayload("00000000-0000-0000-0000-000000000001", base, emptyData());

        expect(changes.deletes).toEqual([
            { entity_type: "wallet", entity_id: "removed" },
            { entity_type: "transaction_group", entity_id: "other-group" },
            { entity_type: "transaction", entity_id: "unrelated" },
        ]);
    });

    it("sends goal fields and movements of an edited wish item", () => {
        const base = emptyData();
        base.wishItems = [goal];
        const target = emptyData();
        const movements = [{ id: "m1", walletId: "wallet-1", amount: 150.5, date: "2026-11-26", note: null }];
        target.wishItems = [{ ...goal, targetMonth: "2027-03", startMonth: null, movements }];

        const changes = buildFinanceChangesPayload(USER_ID, base, target);

        expect(changes.upserts.wish_items).toEqual([expect.objectContaining({ id: "goal-1", target_month: "2027-03-01", movements: [{ id: "m1", wallet_id: "wallet-1", amount: 150.5, date: "2026-11-26", note: null }] })]);
        const roundTrip = fromWishItemRow(toWishItemRow(USER_ID, target.wishItems[0]));
        expect(roundTrip.targetMonth).toBe("2027-03");
        expect(roundTrip.movements).toEqual(movements);
    });

    it("never sends goal balances and sends goal settings only when changed", () => {
        const base = emptyData();
        const target = emptyData();
        target.goalBalances = [{ goalId: "goal-1", taggedNet: 10, autoDeducted: 0, balance: 10, wallets: [] }];

        const unchanged = buildFinanceChangesPayload(USER_ID, base, target);
        expect(unchanged.upserts).not.toHaveProperty("goal_balances");
        expect(unchanged.upserts.goal_settings).toEqual([]);
        expect(unchanged.preferences.planning).not.toHaveProperty("wishlistSelections");

        target.goalSettings = { deductionRule: "fixed_goal", deductionGoalId: "goal-1", headerBalanceMode: "free_only" };
        const changed = buildFinanceChangesPayload(USER_ID, base, target);
        expect(changed.upserts.goal_settings).toEqual([{ deduction_rule: "fixed_goal", deduction_goal_id: "goal-1", header_balance_mode: "free_only" }]);
        expect(changed.upserts).not.toHaveProperty("goal_balances");
    });

    it("reads goal balances and settings from changes and applies goal_balance tombstones", () => {
        const base = emptyData();
        base.goalBalances = [{ goalId: "old", taggedNet: 5, autoDeducted: 0, balance: 5, wallets: [] }];

        const next = applySupabaseFinanceChangesPage(base, goalPage({
            goal_balances: [{ goal_id: "goal-1", tagged_net: "100.50", auto_deducted: "20", balance: "80.50", wallets: [{ wallet_id: "w1", reserved: "100.50", deducted: "20", balance: "80.50" }] }],
            goal_settings: { deduction_rule: "proportional", deduction_goal_id: null, header_balance_mode: "total" },
            tombstones: [{ entity_type: "goal_balance", entity_id: "old", related_id: "", version: 2, deleted_at: "2026-01-02T00:00:00.000Z", deleted_by: null }],
        }));

        expect(next.goalBalances).toEqual([{ goalId: "goal-1", taggedNet: 100.5, autoDeducted: 20, balance: 80.5, wallets: [{ walletId: "w1", reserved: 100.5, deducted: 20, balance: 80.5 }] }]);
        expect(next.goalSettings.deductionRule).toBe("proportional");
    });
});
