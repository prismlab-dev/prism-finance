import { describe, expect, it } from "vitest";
import type { GoalMovement } from "../../../context/finance/domainTypes";
import { buildGoalMovements } from "./goalMovements";

const movement = (id: string, walletId: string, amount: number, date: string): GoalMovement => ({ id, walletId, amount, date, note: null });

describe("buildGoalMovements", () => {
    it("agrupa reservas e devoluções de todas as carteiras por mês, do mais recente", () => {
        const months = buildGoalMovements({ movements: [movement("c", "w", 1500, "2026-11-05"), movement("a", "w", 1000, "2026-12-01"), movement("b", "other", -1200, "2026-11-18")] });

        expect(months.map((month) => [month.monthKey, month.total, month.movements.length])).toEqual([["2026-12", 1000, 1], ["2026-11", 300, 2]]);
        expect(months[1].movements.map((item) => item.amount)).toEqual([-1200, 1500]);
    });

    it("meta sem movimentos não tem movimentações", () => {
        expect(buildGoalMovements({ movements: [] })).toEqual([]);
    });
});
