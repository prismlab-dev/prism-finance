import { describe, expect, it } from "vitest";
import { normalizeCreditCardInvoice } from "../financeCore";
import { fixtureCard, fixtureGroup, fixtureSnapshot, fixtureTransaction, fixtureWallet } from "../financeTestFixtures";
import { deleteTransactionsBulkSnapshot } from "./deleteTransactions";

const installments = fixtureGroup({ id: "parcelas", transactionMode: "installment", installmentCount: 3, totalAmount: 300 });
const recurring = fixtureGroup({ id: "aluguel", transactionMode: "recurring", recurrenceRule: {
    frequency: "monthly", interval: 1, amount: 100, anchorDate: "2026-01-05", end: { type: "never" }, notes: null,
    excludedDates: [], sourceWalletId: fixtureWallet.id, destinationWalletId: null, creditCardId: null, tagIds: [],
} });
const rows = [
    fixtureTransaction({ id: "avulsa" }),
    fixtureTransaction({ id: "parcela-1", groupId: installments.id, installmentNumber: 1 }),
    fixtureTransaction({ id: "parcela-2", groupId: installments.id, installmentNumber: 2, scheduledDate: "2026-02-05" }),
    fixtureTransaction({ id: "aluguel-1", groupId: recurring.id, occurrenceNumber: 1 }),
];

describe("bulk deletion", () => {
    it("removes only the selected rows, projected occurrence included", () => {
        const snapshot = fixtureSnapshot([fixtureGroup(), installments, recurring], rows);

        const result = deleteTransactionsBulkSnapshot(snapshot, ["avulsa", "parcela-2", "aluguel-1", "occurrence-aluguel-3", "avulsa"], "2026-01-10");

        expect(result.transactions.map((item) => item.id)).toEqual(["parcela-1"]);
        const rule = result.transactionGroups.find((group) => group.id === recurring.id)!.recurrenceRule!;
        expect(rule.excludedDates).toEqual(["2026-01-05", "2026-03-05"]);
        expect(rule.stopNumber).toBeUndefined();
    });

    it("changes nothing when one row belongs to a paid invoice", () => {
        const cardGroup = fixtureGroup({ id: "cartao", sourceWalletId: null, creditCardId: fixtureCard.id });
        const invoiceId = `invoice-${fixtureCard.id}-2026-02`;
        const charge = fixtureTransaction({ id: "compra", groupId: cardGroup.id, invoiceId, commitment: "posted" });
        const payment = fixtureTransaction({ id: "pagamento", status: "paid", paidAt: "2026-02-17T12:00:00Z", paymentForInvoiceId: invoiceId });
        const snapshot = fixtureSnapshot([fixtureGroup(), cardGroup], [fixtureTransaction({ id: "avulsa" }), charge, payment]);
        snapshot.creditCardInvoices = [normalizeCreditCardInvoice({ id: invoiceId, creditCardId: fixtureCard.id, cycleKey: "2026-02",
            totalAmount: 100, paidAmount: 100 }, new Set([fixtureCard.id]))];
        const original = structuredClone(snapshot);

        expect(() => deleteTransactionsBulkSnapshot(snapshot, ["avulsa", "compra"], "2026-02-20")).toThrow("Reverta o pagamento");
        expect(snapshot).toEqual(original);
        // Pagamento de fatura selecionado junto é ignorado, não excluído.
        expect(deleteTransactionsBulkSnapshot(snapshot, ["pagamento"], "2026-02-20")).toBe(snapshot);
    });
});
