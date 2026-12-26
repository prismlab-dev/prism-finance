import { describe, expect, it } from "vitest";
import type { SupabaseFinanceData } from "../../../supabase/finance";
import { createFinanceSnapshot } from "../financeCore";
import { fixtureWallet } from "../financeTestFixtures";
import type { FinanceSnapshot, GoalMovement, WishItem } from "../domainTypes";
import { mergeSupabaseFinanceData } from "../financeSyncMerge";
import { buildGoalCompletion, type GoalPayment } from "./goalCompletion";

const goal: WishItem = {
    id: "goal-1", userId: null, value: 600, categoryId: "", priority: 2, description: "Bicicleta", link: null, imageUrl: null,
    isActive: true, createdAt: "2026-01-01T12:00:00Z", targetMonth: null, startMonth: null, status: "active",
    completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null, movements: [],
};
const now = "2026-11-26T12:00:00Z";
const movement = (id: string, amount: number): GoalMovement => ({ id, walletId: fixtureWallet.id, amount, date: "2026-11-26", note: null });

function data(snapshot: FinanceSnapshot): SupabaseFinanceData {
    return { ...snapshot, favoriteWalletId: null };
}
function baseData(goals: WishItem[] = [goal]): SupabaseFinanceData {
    return data(createFinanceSnapshot([fixtureWallet], [], [], null, [], [], [], [], [], [], goals, []));
}
function complete(from: SupabaseFinanceData, payment: GoalPayment, paidAmount = 500): SupabaseFinanceData {
    return data(buildGoalCompletion({ snapshot: from, goal: from.wishItems.find((item) => item.id === goal.id)!, paidAmount, payment, date: "2026-11-26", now }));
}
const payFromMain: GoalPayment = { kind: "wallet", walletId: fixtureWallet.id };
const withMovements = (from: SupabaseFinanceData, movements: GoalMovement[]): SupabaseFinanceData => ({
    ...from, wishItems: from.wishItems.map((item) => (item.id === goal.id ? { ...item, movements } : item)),
});

describe("merge de metas", () => {
    it("conclusão concorrente: mantém a do servidor e descarta a compra local", () => {
        const base = baseData();
        const remote = complete(base, payFromMain);
        const target = complete(base, payFromMain);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.transactions.map((item) => item.id).sort()).toEqual(remote.transactions.map((item) => item.id).sort());
        expect(merged.transactionGroups.map((item) => item.id).sort()).toEqual(remote.transactionGroups.map((item) => item.id).sort());
        expect(merged.wishItems.find((item) => item.id === goal.id)).toEqual(remote.wishItems.find((item) => item.id === goal.id));
    });

    it("meta excluída no servidor: descarta a conclusão local junto com a meta", () => {
        const base = baseData();
        const remote = { ...base, wishItems: [] };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: complete(base, payFromMain) });
        expect(merged.wishItems).toEqual([]);
        expect(merged.transactions).toEqual([]);
        expect(merged.transactionGroups).toEqual([]);
        expect(merged.ledgerEntries).toEqual([]);
    });

    it("movimentos feitos nos dois lados se somam", () => {
        const base = withMovements(baseData(), [movement("m0", 100)]);
        const remote = withMovements(base, [movement("m0", 100), movement("remote", 50)]);
        const target = withMovements(base, [movement("m0", 100), movement("local", -30)]);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.wishItems[0].movements.map((item) => item.id)).toEqual(["m0", "remote", "local"]);
    });

    it("movimento removido aqui não volta; o removido no servidor não reaparece", () => {
        const base = withMovements(baseData(), [movement("a", 100), movement("b", 50)]);
        const remote = withMovements(base, [movement("b", 50)]);
        const target = withMovements(base, [movement("a", 100)]);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.wishItems[0].movements).toEqual([]);
    });
});
