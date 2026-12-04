import { describe, expect, it } from "vitest";
import type { Category, PlanningBudget, Transaction, WishItem } from "../domainTypes";
import { assessGoalFeasibility, averageMonthlySurplus, expectedProgress, monthlyNeeded } from "./goalPlanning";

const NOW = "2026-11";

function goal(overrides: Partial<WishItem> = {}): WishItem {
    return { id: "g", value: 600, targetMonth: "2027-02", startMonth: null, createdAt: "2026-01-01T12:00:00Z", status: "active", ...overrides } as WishItem;
}

function tx(id: string, type: Transaction["type"], value: number, date: string, overrides: Partial<Transaction> = {}): Transaction {
    return { id, type, value, date, status: "paid", categoryId: null, tagIds: [], systemKind: null, creditCardId: null, ...overrides } as Transaction;
}

describe("monthlyNeeded", () => {
    it("divide o restante pelos meses, contando o mês final", () => expect(monthlyNeeded(goal(), 0, NOW)).toBe(150));
    it("mês atual ou passado vale 1 mês", () => {
        expect(monthlyNeeded(goal({ targetMonth: NOW }), 100, NOW)).toBe(500);
        expect(monthlyNeeded(goal({ targetMonth: "2026-01" }), 100, NOW)).toBe(500);
    });
    it("sem data retorna null", () => expect(monthlyNeeded(goal({ targetMonth: null }), 0, NOW)).toBeNull());
});

describe("expectedProgress", () => {
    it("linear do início ao alvo, contando o mês atual e o final", () => {
        // Nov/2026 a Fev/2027 = 4 meses; ao fim de Dez/2026, 2 de 4.
        expect(expectedProgress(goal({ startMonth: "2026-11", targetMonth: "2027-02" }), "2026-12")).toBe(0.5);
    });
    it("antes do início é 0, depois do alvo é 1, sem data é null", () => {
        expect(expectedProgress(goal({ startMonth: "2027-01" }), NOW)).toBe(0);
        expect(expectedProgress(goal({ startMonth: "2026-01", targetMonth: "2026-05" }), NOW)).toBe(1);
        expect(expectedProgress(goal({ targetMonth: null }), NOW)).toBeNull();
    });
});

describe("averageMonthlySurplus", () => {
    it("média dos 3 meses fechados, só pagos, sem transferências", () => {
        const list = [
            tx("a", "income", 3000, "2026-10-05"),
            tx("b", "spending", 1500, "2026-09-10"),
            tx("c", "transfer", 999, "2026-09-10"),
            tx("d", "spending", 900, "2026-08-10", { status: "pending" }),
            tx("e", "income", 9999, "2026-11-02"),
        ];
        expect(averageMonthlySurplus(list, NOW)).toBe(500);
    });
});

describe("assessGoalFeasibility", () => {
    const budget: PlanningBudget = { id: "b1", name: "Mercado", include: [{ kind: "category", categoryId: "food" }], exclude: [], amount: 300, alertPercent: 80, createdAt: "2026-01-01T00:00:00.000Z" };
    const spend = ["2026-10-03", "2026-09-03", "2026-08-03"].map((d, i) => tx(`s${i}`, "spending", 400, d, { categoryId: "food" }));
    const base = { goal: goal({ value: 1700, targetMonth: NOW }), balance: 0, otherGoalsMonthly: 0, surplus: 500, budgets: [budget], categories: [] as Category[], transactions: spend, currentMonthKey: NOW };

    it("inviável sugere orçamento e data", () => {
        const r = assessGoalFeasibility(base);
        expect(r).toMatchObject({ monthly: 1700, fits: false, shortfall: 1200 });
        expect(r.suggestions[0]).toEqual({ kind: "budget", budgetId: "b1", name: "Mercado", excess: 100 });
        expect(r.suggestions[r.suggestions.length - 1]).toEqual({ kind: "date", monthKey: "2027-02" });
        expect(r.suggestions.length).toBeLessThanOrEqual(3);
    });
    it("sobra <= 0 não sugere data", () => {
        const r = assessGoalFeasibility({ ...base, surplus: 0 });
        expect(r.suggestions.some((s) => s.kind === "date")).toBe(false);
    });
    it("cabe", () => expect(assessGoalFeasibility({ ...base, surplus: 2000 })).toMatchObject({ fits: true, shortfall: 0, suggestions: [] }));
    it("regra de categoria-pai casa subcategoria", () => {
        const sub = spend.map((t) => ({ ...t, categoryId: "sub" }));
        const categories = [{ id: "sub", parentId: "food" }] as Category[];
        expect(assessGoalFeasibility({ ...base, categories, transactions: sub }).suggestions[0]).toMatchObject({ kind: "budget" });
        expect(assessGoalFeasibility({ ...base, transactions: sub }).suggestions.some((s) => s.kind === "budget")).toBe(false);
    });
    it("categoria: último mês fechado vs média dos 6 anteriores", () => {
        const hist = ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"].map((m, i) => tx(`h${i}`, "spending", 100, `${m}-05`, { categoryId: "fun" }));
        const last = tx("l", "spending", 400, "2026-10-05", { categoryId: "fun" });
        const cur = tx("c", "spending", 9000, "2026-11-05", { categoryId: "fun" });
        const r = assessGoalFeasibility({ ...base, budgets: [], transactions: [...hist, last, cur] });
        expect(r.suggestions[0]).toEqual({ kind: "category", categoryId: "fun", excess: 300 });
    });
});
