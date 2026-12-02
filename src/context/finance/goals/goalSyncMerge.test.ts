import { describe, expect, it } from "vitest";
import type { SupabaseFinanceData } from "../../../supabase/finance";
import { createFinanceSnapshot, normalizeWallet } from "../financeCore";
import { fixtureWallet } from "../financeTestFixtures";
import type { FinanceSnapshot, GoalBalance, WishItem } from "../domainTypes";
import { mergeSupabaseFinanceData } from "../financeSyncMerge";
import { createTransactionSnapshot } from "../transactionCreation/createTransactionSnapshot";
import { buildGoalCompletion, type GoalPayment } from "./goalCompletion";

const goalWallet = normalizeWallet({ id: "wallet-goal", name: "Reserva", initialBalance: 0, createdAt: "2026-01-01T12:00:00Z" });
const otherWallet = normalizeWallet({ id: "wallet-other", name: "Outra", initialBalance: 0, createdAt: "2026-01-01T12:00:00Z" });
const goal: WishItem = {
    id: "goal-1", userId: null, value: 600, categoryId: "", priority: 2, description: "Bicicleta", link: null, imageUrl: null,
    isActive: true, createdAt: "2026-01-01T12:00:00Z", targetMonth: null, walletId: goalWallet.id, status: "active",
    completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null,
};
const now = "2026-11-26T12:00:00Z";

function data(snapshot: FinanceSnapshot): SupabaseFinanceData {
    return { ...snapshot, favoriteWalletId: null };
}
function baseData(balance: number, goals: WishItem[] = [goal]): SupabaseFinanceData {
    const balances: GoalBalance[] = goals.map((item) => ({ goalId: item.id, taggedNet: balance, autoDeducted: 0, balance }));
    return data(createFinanceSnapshot([fixtureWallet, goalWallet, otherWallet], [], [], null, [], [], [], [], [], [], goals, [], undefined, balances));
}
function complete(from: SupabaseFinanceData, balance: number, payment: GoalPayment, paidAmount = 500): SupabaseFinanceData {
    return data(buildGoalCompletion({ snapshot: from, goal: from.wishItems.find((item) => item.id === goal.id)!, balance, paidAmount, payment, date: "2026-11-26", now }));
}
const payFromMain: GoalPayment = { kind: "wallet", walletId: fixtureWallet.id };
const refundsOf = (merged: SupabaseFinanceData) => merged.transactions.filter((item) => item.goalId === goal.id
    && merged.transactionGroups.find((group) => group.id === item.groupId)?.type === "transfer");

describe("merge de metas", () => {
    it("conclusão concorrente: mantém a do servidor e descarta a compra local", () => {
        const base = baseData(600);
        const remote = { ...complete(base, 600, payFromMain), goalBalances: [] };
        const target = complete(base, 600, payFromMain);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.transactions.map((item) => item.id).sort()).toEqual(remote.transactions.map((item) => item.id).sort());
        expect(merged.transactionGroups.map((item) => item.id).sort()).toEqual(remote.transactionGroups.map((item) => item.id).sort());
        expect(merged.wishItems.find((item) => item.id === goal.id)).toEqual(remote.wishItems.find((item) => item.id === goal.id));
    });

    it("conclusão em base antiga: recalcula a transferência pelo saldo atual da meta", () => {
        const base = baseData(600);
        const remote = { ...base, goalBalances: [{ goalId: goal.id, taggedNet: 200, autoDeducted: 0, balance: 200 }] };
        const target = complete(base, 600, payFromMain);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        const transfer = merged.transactions.find((item) => item.goalId === goal.id)!;
        expect(transfer.amount).toBe(200);
        expect(merged.transactionGroups.find((item) => item.id === transfer.groupId)?.totalAmount).toBe(200);
        expect(merged.ledgerEntries.filter((entry) => entry.transactionId === transfer.id).map((entry) => Math.abs(entry.amount))).toEqual([200, 200]);
    });

    it("conclusão em base antiga com meta zerada no servidor: descarta a transferência", () => {
        const base = baseData(600);
        const remote = { ...base, goalBalances: [] };
        const target = complete(base, 600, payFromMain);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.transactions.filter((item) => item.goalId === goal.id)).toEqual([]);
        expect(merged.transactions).toHaveLength(1);
        expect(merged.wishItems.find((item) => item.id === goal.id)?.status).toBe("completed");
    });

    const tagged = (base: SupabaseFinanceData) => data(createTransactionSnapshot(base, {
        id: "tx-in", type: "transfer", amount: 50, date: "2026-11-26", walletId: fixtureWallet.id, destinationWalletId: goalWallet.id,
        description: "Guardar", status: "paid", goalId: goal.id,
    }, { now }));

    it("limpa a meta local quando a meta foi excluída no servidor", () => {
        const base = baseData(0);
        const remote = { ...base, wishItems: [], goalBalances: [] };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: tagged(base) });
        expect(merged.transactions.find((item) => item.id === "tx-in")?.goalId ?? null).toBeNull();
    });

    it("limpa a meta local quando a meta mudou de carteira no servidor", () => {
        const base = baseData(0);
        const remote = { ...base, wishItems: [{ ...goal, walletId: otherWallet.id }] };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: tagged(base) });
        expect(merged.transactions.find((item) => item.id === "tx-in")?.goalId ?? null).toBeNull();
    });

    it("limpa a meta local quando a meta já foi concluída no servidor", () => {
        const base = baseData(0);
        const remote = { ...base, wishItems: [{ ...goal, status: "completed" as const, completedAt: now, paidAmount: 1 }] };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: tagged(base) });
        expect(merged.transactions.find((item) => item.id === "tx-in")?.goalId ?? null).toBeNull();
    });

    it("mantém a meta local quando ela continua válida", () => {
        const base = baseData(0);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: base, targetData: tagged(base) });
        expect(merged.transactions.find((item) => item.id === "tx-in")?.goalId).toBe(goal.id);
    });

    it("aporte local antes da conclusão: recalcula só a devolução, não o aporte", () => {
        const base = baseData(400);
        const remote = { ...base, goalBalances: [{ goalId: goal.id, taggedNet: 450, autoDeducted: 0, balance: 450 }] };
        const target = complete(tagged(base), 400, payFromMain);
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.transactions.find((item) => item.id === "tx-in")?.amount).toBe(50);
        expect(refundsOf(merged).filter((item) => item.id !== "tx-in").map((item) => item.amount)).toEqual([450]);
    });

    it("meta excluída no servidor: descarta a conclusão local junto com a meta", () => {
        const base = baseData(600);
        const remote = { ...base, wishItems: [], goalBalances: [] };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: complete(base, 600, payFromMain) });
        expect(merged.wishItems).toEqual([]);
        expect(merged.transactions).toEqual([]);
        expect(merged.transactionGroups).toEqual([]);
        expect(merged.ledgerEntries).toEqual([]);
    });

    it("saldo local zerado e confirmado positivo: cria a devolução pelo saldo do servidor", () => {
        const base = baseData(0);
        const remote = { ...base, goalBalances: [{ goalId: goal.id, taggedNet: 400, autoDeducted: 0, balance: 400 }] };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: complete(base, 0, payFromMain) });
        const [refund] = refundsOf(merged);
        expect(refund?.amount).toBe(400);
        expect(merged.ledgerEntries.filter((entry) => entry.transactionId === refund?.id).map((entry) => entry.amount).sort()).toEqual([-400, 400]);
        expect(merged.transactions).toHaveLength(2);
    });
});
