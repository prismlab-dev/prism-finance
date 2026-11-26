import { describe, expect, it } from "vitest";
import { dropDanglingWalletReferences } from "./rebaseReferences";
import { fixtureSnapshot, fixtureWallet } from "./financeTestFixtures";

describe("dropDanglingWalletReferences", () => {
    it("mantém a despesa sem carteira e descarta a transferência para uma carteira apagada", () => {
        const snapshot = fixtureSnapshot();
        const [group] = snapshot.transactionGroups;
        const transaction = snapshot.transactions.find((item) => item.groupId === group.id)!;
        const transfer = { ...group, id: "transfer", type: "transfer" as const, sourceWalletId: fixtureWallet.id, destinationWalletId: "apagada" };
        const data = {
            ...snapshot,
            transactionGroups: [{ ...group, sourceWalletId: "apagada" }, transfer],
            transactions: [transaction, { ...transaction, id: "transfer-tx", groupId: transfer.id }],
            favoriteWalletId: "apagada",
        };

        const result = dropDanglingWalletReferences(data);

        expect(result.transactionGroups.map((item) => [item.id, item.sourceWalletId])).toEqual([[group.id, null]]);
        expect(result.transactions.map((item) => item.id)).toEqual([transaction.id]);
        expect(result.favoriteWalletId).toBeNull();
    });
});
