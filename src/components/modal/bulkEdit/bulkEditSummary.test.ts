import { describe, expect, it } from "vitest";
import type { Transaction } from "../../../context/FinanceContext";
import { countChanged, describeTotals } from "./bulkEditSummary";

const transaction = (overrides: Partial<Transaction>) => ({ type: "spending", value: 10, categoryId: "a", beneficiaryId: null, status: "pending", tagIds: ["t1"], ...overrides }) as Transaction;

describe("resumo da edição em massa", () => {
    const list = [transaction({}), transaction({ categoryId: "b", status: "paid" }), transaction({ type: "income", value: 5, tagIds: [] })];

    it("conta só as transações que mudam de verdade", () => {
        expect(countChanged(list, {})).toBe(0);
        expect(countChanged(list, { categoryId: "a" })).toBe(1);
        expect(countChanged(list, { tagIdsToAdd: ["t1"] })).toBe(1);
        expect(countChanged(list, { categoryId: "a", status: "paid" })).toBe(3);
        expect(countChanged([transaction({ paymentForInvoiceId: "f1" })], { status: "skipped" })).toBe(0);
    });

    it("totaliza por tipo sem misturar receita e despesa", () => {
        expect(describeTotals(list)).toEqual(["Despesas R$ 20,00", "Receitas R$ 5,00"]);
    });
});
