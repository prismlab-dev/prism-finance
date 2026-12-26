import { describe, expect, it } from "vitest";
import { getPlanningMonthLevel } from "./planningMonthLevel";

describe("nível do saldo final do mês", () => {
    it("separa folga, atenção, apertado e negativo", () => {
        expect([150, 149, 50, 49, 0, -0.01].map((end) => getPlanningMonthLevel(end, 1000))).toEqual(["ok", "warn", "warn", "risk", "risk", "bad"]);
    });
});
