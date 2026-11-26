import { describe, expect, it } from "vitest";
import type { Wallet, WishItem } from "../../../context/FinanceContext";
import { groupGoals } from "./useGoalsPage";

const wallet: Wallet = { id: "w1", name: "Caixinha", icon: "", type: "checking", balance: 1000, initialBalance: 0, currency: "BRL", color: "#fff", isActive: true, includeInMainTotals: true, createdAt: "2026-01-01" };

function goal(id: string, overrides: Partial<WishItem> = {}): WishItem {
    return { id, userId: null, value: 500, categoryId: "c1", priority: 2, description: id, link: null, imageUrl: null, isActive: true, createdAt: "2026-01-01", targetMonth: null, walletId: "w1", status: "active", completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null, ...overrides };
}

describe("groupGoals", () => {
    it("separa ativas por carteira, desejos e concluídas, com livre = saldo − reservado", () => {
        const result = groupGoals({
            wishItems: [goal("viagem"), goal("kindle", { walletId: null }), goal("carro", { status: "completed", completedAt: "2026-10-01", paidAmount: 450 })],
            wallets: [wallet],
            balances: new Map([["viagem", { goalId: "viagem", taggedNet: 300, autoDeducted: 0, balance: 300 }]]),
            categories: [],
            budgets: [],
            transactions: [],
            currentMonthKey: "2026-11",
            searchTerm: "",
            sort: "price",
        });

        expect(result.walletSections).toHaveLength(1);
        expect(result.walletSections[0].goals.map((view) => view.goal.id)).toEqual(["viagem"]);
        expect(result.walletSections[0].free).toBe(700);
        expect(result.wishes.map((view) => view.goal.id)).toEqual(["kindle"]);
        expect(result.completed.map((item) => item.id)).toEqual(["carro"]);
    });

    it("a busca esconde cards sem mudar o livre", () => {
        const result = groupGoals({
            wishItems: [goal("viagem"), goal("carro")],
            wallets: [wallet],
            balances: new Map([["carro", { goalId: "carro", taggedNet: 200, autoDeducted: 0, balance: 200 }]]),
            categories: [],
            budgets: [],
            transactions: [],
            currentMonthKey: "2026-11",
            searchTerm: "viagem",
            sort: "price",
        });

        expect(result.walletSections[0].visibleGoals.map((view) => view.goal.id)).toEqual(["viagem"]);
        expect(result.walletSections[0].free).toBe(800);
    });

    it("mantém o livre em zero quando as reservas somam todo o saldo em centavos", () => {
        const result = groupGoals({
            wishItems: [goal("viagem"), goal("carro")],
            wallets: [{ ...wallet, balance: 0.3 }],
            balances: new Map([
                ["viagem", { goalId: "viagem", taggedNet: 0.1, autoDeducted: 0, balance: 0.1 }],
                ["carro", { goalId: "carro", taggedNet: 0.2, autoDeducted: 0, balance: 0.2 }],
            ]),
            categories: [],
            budgets: [],
            transactions: [],
            currentMonthKey: "2026-11",
            searchTerm: "",
            sort: "price",
        });

        expect(result.walletSections[0].free).toBe(0);
    });
});
