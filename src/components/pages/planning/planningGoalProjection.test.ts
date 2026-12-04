import { describe, expect, it } from "vitest";
import type { GoalMovement, WishItem } from "../../../context/FinanceContext";
import { buildGoalProjectionItems } from "./planningTimelineUtils";

const movement = (id: string, walletId: string, amount: number, date: string): GoalMovement => ({ id, walletId, amount, date, note: null });
const goalWith = (value: number, targetMonth: string, movements: GoalMovement[], startMonth: string | null = null) =>
    ({ id: "lava", description: "Lava e seca", value, targetMonth, startMonth, createdAt: "2026-12-15T12:00:00Z", isActive: true, status: "active", movements }) as WishItem;
const build = (goal: WishItem, balance: number, walletIds = ["c6", "nu"], toggled: string[] = []) =>
    buildGoalProjectionItems({ goals: [goal], goalBalances: new Map([["lava", balance]]), transactions: [], walletIds: new Set(walletIds), toggledIds: new Set(toggled), currentMonth: "2027-01" });

describe("buildGoalProjectionItems", () => {
    it("o guardado no mês abate a parcela prevista só daquele mês", () => {
        // R$ 1.000 de jan a out (inclusive) = R$ 100/mês; R$ 50 guardados em janeiro.
        const byMonth = build(goalWith(1000, "2027-10", [movement("m1", "c6", 50, "2027-01-10")]), 50);
        expect(byMonth.get("2027-01")?.map((item) => [item.kind, item.amount])).toEqual([["expected", 50], ["saved", 50]]);
        expect(byMonth.get("2027-02")?.map((item) => [item.kind, item.amount])).toEqual([["expected", 100]]);
        expect(byMonth.get("2027-10")?.map((item) => [item.kind, item.amount])).toEqual([["expected", 100]]);
        expect(byMonth.has("2027-11")).toBe(false);
    });

    it("guardar a parcela inteira (ou mais) tira o previsto do mês", () => {
        const byMonth = build(goalWith(1000, "2027-10", [movement("m1", "c6", 150, "2027-01-10")]), 150);
        expect(byMonth.get("2027-01")?.map((item) => item.kind)).toEqual(["saved"]);
        expect(byMonth.get("2027-02")?.[0].amount).toBe(100);
    });

    it("guardado de meses anteriores reduz as parcelas restantes", () => {
        const byMonth = build(goalWith(1000, "2027-10", [movement("old", "c6", 500, "2026-12-01")]), 500);
        expect(byMonth.get("2027-01")?.map((item) => [item.kind, item.amount])).toEqual([["expected", 50]]);
    });

    it("mês inicial no futuro: as parcelas começam nele e dividem só os meses dali até o alvo", () => {
        // R$ 1.000 de abril a outubro (inclusive) = 7 meses.
        const byMonth = build(goalWith(1000, "2027-10", [], "2027-04"), 0);
        expect(byMonth.has("2027-01")).toBe(false);
        expect(byMonth.has("2027-03")).toBe(false);
        expect(byMonth.get("2027-04")?.[0].amount).toBe(142.86);
        expect(byMonth.get("2027-10")?.[0].amount).toBe(142.86);
    });

    it("previsto vem desligado e guardado ligado; toggledIds inverte", () => {
        const byMonth = build(goalWith(1000, "2027-10", [movement("m1", "c6", 50, "2027-01-10")]), 50, ["c6"], ["goal-expected:lava:2027-01"]);
        expect(byMonth.get("2027-01")?.map((item) => [item.kind, item.isDisabled])).toEqual([["expected", false], ["saved", false]]);
        expect(byMonth.get("2027-02")?.[0].isDisabled).toBe(true);
    });

    it("movimentos em carteiras fora do Planejamento não viram linha de guardado, mas abatem o previsto", () => {
        const byMonth = build(goalWith(1000, "2027-10", [movement("m1", "fora", 50, "2027-01-10")]), 50, ["nu"]);
        expect(byMonth.get("2027-01")?.map((item) => [item.kind, item.amount])).toEqual([["expected", 50]]);
    });
});
