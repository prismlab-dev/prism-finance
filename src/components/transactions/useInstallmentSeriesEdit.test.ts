import { describe, expect, it } from "vitest";
import { fixtureGroup, fixtureSnapshot, fixtureTransaction } from "../../context/finance/financeTestFixtures";
import { updateTransactionSeriesSnapshot } from "../../context/finance/transactionSeries/updateTransactionSeriesSnapshot";
import { customInstallmentAmounts } from "./installmentPreview";
import { buildInstallmentSeriesBase, installmentAmountsByNumber } from "./useInstallmentSeriesEdit";

describe("installment series edit", () => {
    it("keeps each amount on its original installment when one was deleted", () => {
        const group = fixtureGroup({ transactionMode: "installment", installmentCount: 3, totalAmount: 40 });
        const parcels = [fixtureTransaction({ id: "p1", installmentNumber: 1, amount: 10 }), fixtureTransaction({ id: "p3", installmentNumber: 3, amount: 30, scheduledDate: "2026-03-05" })];
        const snapshot = fixtureSnapshot([group], parcels);
        const base = buildInstallmentSeriesBase(snapshot.transactions, snapshot.transactions[1], snapshot.creditCardInvoices);
        expect(base.total).toBe(40);
        const positional = customInstallmentAmounts(base.total, Number(base.countInput), base.initialOverrides) ?? [];
        const installmentAmounts = installmentAmountsByNumber(base.numbers, positional, base.total);
        const result = updateTransactionSeriesSnapshot({ snapshot, transactionId: "p3", scope: "all",
            draft: { value: positional[base.selectedIndex], installmentAmounts } });
        expect(result.snapshot.transactions.map((row) => row.amount)).toEqual([10, 30]);
    });

    it("rejects amounts that do not add up to the total", () => {
        expect(() => installmentAmountsByNumber([1, 3], [10, 20], 40)).toThrow();
    });
});
