import { describe, expect, it } from "vitest";
import { getNextCardDates } from "./cardDates";

describe("getNextCardDates", () => {
    it("vence no mês seguinte quando o dia é menor que o do fechamento", () => {
        expect(getNextCardDates(28, 5, new Date(2026, 11, 24))).toEqual({ closing: "28/12", due: "05/01" });
    });
    it("limita o dia ao fim do mês", () => {
        expect(getNextCardDates(31, 10, new Date(2027, 1, 1))).toEqual({ closing: "28/02", due: "10/03" });
    });
});
