import { describe, expect, it } from "vitest";
import { normalizeStatementFilterState } from "./statementPageShared";

describe("normalizeStatementFilterState", () => {
    it("mantém só um cartão, pois o extrato opera por cartão", () => {
        expect(normalizeStatementFilterState({ selectedMonth: "2026-10", selectedCardIds: ["a", "b"] }).selectedCardIds).toEqual(["a"]);
    });
    it("aceita o formato antigo com um único cartão", () => {
        expect(normalizeStatementFilterState({ selectedCardId: "a" }).selectedCardIds).toEqual(["a"]);
    });
});
