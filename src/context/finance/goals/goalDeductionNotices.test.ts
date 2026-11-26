import { describe, expect, it } from "vitest";
import type { GoalBalance, WishItem } from "../domainTypes";
import { diffGoalDeductions, eligibleGoalsForWallets, headerBalanceExcludingGoals } from "./goalDeductionNotices";

function balance(goalId: string, autoDeducted: number, value = 1000): GoalBalance {
    return { goalId, taggedNet: value, autoDeducted, balance: Math.max(0, value - autoDeducted) };
}

function goal(id: string, overrides: Partial<WishItem> = {}): WishItem {
    return { id, status: "active", walletId: "w1", countsInHeader: null, ...overrides } as WishItem;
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
});

describe("eligibleGoalsForWallets", () => {
    it("só metas ativas da carteira de origem ou destino", () => {
        const goals = [goal("a"), goal("b", { walletId: "w2" }), goal("c", { status: "completed" }), goal("d", { walletId: null })];
        expect(eligibleGoalsForWallets(goals, ["w1", null]).map((item) => item.id)).toEqual(["a"]);
        expect(eligibleGoalsForWallets(goals, ["w1", "w2"]).map((item) => item.id)).toEqual(["a", "b"]);
        expect(eligibleGoalsForWallets(goals, [null])).toEqual([]);
        expect(eligibleGoalsForWallets(goals, ["w1"], "c").map((item) => item.id)).toEqual(["a", "c"]);
    });
});
