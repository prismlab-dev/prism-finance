import { describe, expect, it } from "vitest";
import type { GoalBalance, Wallet, WishItem } from "../../../context/FinanceContext";
import { groupGoals } from "./useGoalsPage";

const wallet: Wallet = { id: "w1", name: "Caixinha", icon: "", type: "checking", balance: 1000, initialBalance: 0, currency: "BRL", color: "#fff", isActive: true, includeInMainTotals: true, createdAt: "2026-01-01" };

function goal(id: string, overrides: Partial<WishItem> = {}): WishItem {
    return { id, userId: null, value: 500, categoryId: "c1", priority: 2, description: id, link: null, imageUrl: null, isActive: true, createdAt: "2026-01-01", targetMonth: null, startMonth: null, status: "active", completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null, movements: [], ...overrides };
}

const held = (goalId: string, byWallet: Record<string, number>): [string, GoalBalance] => {
    const wallets = Object.entries(byWallet).map(([walletId, amount]) => ({ walletId, reserved: amount, deducted: 0, balance: amount }));
    const total = wallets.reduce((sum, item) => sum + item.balance, 0);
    return [goalId, { goalId, taggedNet: total, autoDeducted: 0, balance: total, wallets }];
};

const base = { categories: [], budgets: [], transactions: [], currentMonthKey: "2026-11", searchTerm: "", sort: "price" as const };

describe("groupGoals", () => {
    it("separa metas com dinheiro por carteira, desejos e concluídas, com livre = saldo − reservado", () => {
        const result = groupGoals({
            ...base,
            wishItems: [goal("viagem"), goal("kindle"), goal("carro", { status: "completed", completedAt: "2026-10-01", paidAmount: 450 })],
            wallets: [wallet, { ...wallet, id: "w2", name: "Conta", balance: 50 }],
            balances: new Map([held("viagem", { w1: 300, w2: 20 })]),
        });

        expect(result.walletSections.map((section) => [section.wallet.id, section.free, section.goals.map((view) => [view.goal.id, view.reserved])])).toEqual([
            ["w1", 700, [["viagem", 300]]],
            ["w2", 30, [["viagem", 20]]],
        ]);
        expect(result.saving.map((view) => [view.goal.id, view.reserved])).toEqual([["viagem", 320]]);
        expect(result.wishes.map((view) => view.goal.id)).toEqual(["kindle"]);
        expect(result.completed.map((item) => item.id)).toEqual(["carro"]);
    });

    it("a busca esconde cards sem mudar o livre", () => {
        const result = groupGoals({
            ...base,
            searchTerm: "viagem",
            wishItems: [goal("viagem"), goal("carro")],
            wallets: [wallet],
            balances: new Map([held("viagem", { w1: 100 }), held("carro", { w1: 200 })]),
        });

        expect(result.walletSections[0].visibleGoals.map((view) => view.goal.id)).toEqual(["viagem"]);
        expect(result.walletSections[0].free).toBe(700);
    });

    it("mantém o livre em zero quando as reservas somam todo o saldo em centavos", () => {
        const result = groupGoals({
            ...base,
            wishItems: [goal("viagem"), goal("carro")],
            wallets: [{ ...wallet, balance: 0.3 }],
            balances: new Map([held("viagem", { w1: 0.1 }), held("carro", { w1: 0.2 })]),
        });

        expect(result.walletSections[0].free).toBe(0);
    });
});
