import { describe, expect, it } from "vitest";
import { fixtureGroup, fixtureSnapshot, fixtureTransaction } from "../financeTestFixtures";
import { updateTransactionSeriesSnapshot } from "./updateTransactionSeriesSnapshot";

describe("series group metadata", () => {
    it("keeps the purchase title when an installment with its own description edits another field for the whole series", () => {
        const group = fixtureGroup({ transactionMode: "installment", installmentCount: 3, totalAmount: 300, title: "Compra" });
        const parcels = [1, 2, 3].map((number) => fixtureTransaction({ id: `p${number}`, installmentNumber: number, title: number === 2 ? "Parcela especial" : null }));
        const result = updateTransactionSeriesSnapshot({ snapshot: fixtureSnapshot([group], parcels), transactionId: "p2", scope: "all",
            draft: { description: "Parcela especial", notes: "nova anotação" } });
        expect(result.snapshot.transactionGroups[0]).toMatchObject({ title: "Compra", notes: "nova anotação" });
        expect(result.snapshot.transactions[1].title).toBe("Parcela especial");
    });
});
