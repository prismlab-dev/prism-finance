import { describe, expect, it } from "vitest";
import { getTransactionCategoryDisplayLabel } from "./transactionCategory";

describe("rótulo de categoria da transação", () => {
    it("preserva barras no nome da subcategoria ao remover o prefixo do pai", () => {
        expect(getTransactionCategoryDisplayLabel({
            label: "Casa / Escritório / Internet / TV",
            parentLabel: "Casa / Escritório",
        })).toBe("Internet / TV");
    });

    it("preserva rótulos que já contêm apenas o nome da categoria", () => {
        expect(getTransactionCategoryDisplayLabel({
            label: "Internet / TV",
            parentLabel: "Casa",
        })).toBe("Internet / TV");
    });
});
