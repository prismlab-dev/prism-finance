import { describe, expect, it } from "vitest";
import type { GoalBalance, WishItem } from "../domainTypes";
import { diffGoalDeductions, headerBalanceExcludingGoals } from "./goalDeductionNotices";

function balance(goalId: string, autoDeducted: number, value = 1000, walletId = "w1"): GoalBalance {
    const held = Math.max(0, value - autoDeducted);
    return { goalId, taggedNet: value, autoDeducted, balance: held, wallets: [{ walletId, reserved: value, deducted: autoDeducted, balance: held }] };
}

function goal(id: string, overrides: Partial<WishItem> = {}): WishItem {
    return { id, status: "active", countsInHeader: null, ...overrides } as WishItem;
}

describe("diffGoalDeductions", () => {
    it("aumento de 0 para 300 gera aviso de 300", () => {
        expect(diffGoalDeductions(new Map([["g", balance("g", 0)]]), new Map([["g", balance("g", 300)]]))).toEqual([{ goalId: "g", amount: 300 }]);
    });
    it("meta nova com dedução conta a partir de 0", () => {
        expect(diffGoalDeductions(new Map(), new Map([["g", balance("g", 50)]]))).toEqual([{ goalId: "g", amount: 50 }]);
    });
    it("queda ou igual não gera aviso", () => {
        expect(diffGoalDeductions(new Map([["g", balance("g", 300)]]), new Map([["g", balance("g", 100)]]))).toEqual([]);
        expect(diffGoalDeductions(new Map([["g", balance("g", 300)]]), new Map([["g", balance("g", 300)]]))).toEqual([]);
    });
});

describe("headerBalanceExcludingGoals", () => {
    const goals = [goal("a"), goal("b", { countsInHeader: true }), goal("c", { countsInHeader: false }), goal("d", { status: "completed" })];
    const balances = new Map([["a", balance("a", 0, 100)], ["b", balance("b", 0, 200)], ["c", balance("c", 0, 300)], ["d", balance("d", 0, 400)]]);

    it("total: só exclui metas marcadas como fora do header", () => {
        expect(headerBalanceExcludingGoals(1000, goals, balances, "total")).toBe(700);
    });
    it("free_only: exclui metas que seguem o padrão e as marcadas como fora", () => {
        expect(headerBalanceExcludingGoals(1000, goals, balances, "free_only")).toBe(600);
    });
    it("só desconta o que está em carteiras que entram no saldo principal", () => {
        const split: GoalBalance = { goalId: "a", taggedNet: 300, autoDeducted: 0, balance: 300, wallets: [
            { walletId: "w1", reserved: 100, deducted: 0, balance: 100 },
            { walletId: "fora", reserved: 200, deducted: 0, balance: 200 },
        ] };
        expect(headerBalanceExcludingGoals(1000, [goal("a")], new Map([["a", split]]), "free_only", (walletId) => walletId !== "fora")).toBe(900);
    });
});
