import { describe, expect, it } from "vitest";
import { parseSplitValue, previewShares, splitRemainder } from "./teamSplitPreview";

const entries = (...values: number[]) => values.map((value, index) => ({ memberId: `m${index}`, value }));

describe("prévia da divisão da equipe", () => {
    it("divide igual sem perder centavos", () => {
        expect([...previewShares(entries(0, 0, 0), 100, "equal").values()]).toEqual([33.34, 33.33, 33.33]);
    });

    it("deixa fora da prévia a porcentagem não distribuída", () => {
        expect([...previewShares(entries(25, 25), 200, "percent").values()]).toEqual([50, 50]);
        expect(splitRemainder(entries(25, 25), 200, "percent")).toBe(50);
    });

    it("usa o valor fixo digitado e aponta o excesso", () => {
        expect(previewShares(entries(70, 50), 100, "fixed").get("m1")).toBe(50);
        expect(splitRemainder(entries(70, 50), 100, "fixed")).toBe(-20);
    });

    it("lê valor digitado com separador de milhar", () => {
        expect(["1.140,00", "1.140", "33,5", "33.5", "abc"].map(parseSplitValue)).toEqual([1140, 1140, 33.5, 33.5, 0]);
    });

    it("não cria dívida quando o custo é da equipe", () => {
        expect(previewShares(entries(0), 100, "team").size).toBe(0);
    });
});
