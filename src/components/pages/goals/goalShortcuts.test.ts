import { describe, expect, it } from "vitest";
import { amountShortcuts, savingMonthCount } from "./goalShortcuts";

describe("savingMonthCount", () => {
    it("conta o mês final e nunca dá menos que uma parcela", () => {
        const goal = { startMonth: "2026-12", createdAt: "2026-12-01", targetMonth: "2027-04" };
        expect(savingMonthCount(goal, "2026-12")).toBe(5);
        expect(savingMonthCount({ ...goal, targetMonth: "2026-10" }, "2026-12")).toBe(1);
        expect(savingMonthCount({ ...goal, targetMonth: null }, "2026-12")).toBeNull();
    });
});

describe("amountShortcuts", () => {
    const base = { direction: "save" as const, amount: 0, limit: 500, monthly: 80 };

    it("oferece a parcela e o livre ao guardar, e tudo ao tirar", () => {
        expect(amountShortcuts(base).map((item) => item.value)).toEqual([80, 500]);
        expect(amountShortcuts({ ...base, monthly: 0 }).map((item) => item.name)).toEqual(["Todo o livre"]);
        expect(amountShortcuts({ ...base, direction: "withdraw" })).toEqual([{ name: "Tudo desta carteira", value: 500 }]);
    });

    it("acima do limite só oferece usar o limite; sem limite, nada", () => {
        expect(amountShortcuts({ ...base, amount: 600 })).toEqual([{ name: "Usar", value: 500 }]);
        expect(amountShortcuts({ ...base, limit: -10, amount: 600 })).toEqual([]);
    });
});
