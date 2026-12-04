import { describe, expect, it } from "vitest";
import { createFinanceSnapshot } from "../financeCore";
import { fixtureCard, fixtureWallet } from "../financeTestFixtures";
import type { WishItem } from "../domainTypes";
import { buildGoalCompletion, goalIdOfTransaction } from "./goalCompletion";

const goal: WishItem = {
    id: "goal-1", userId: null, value: 600, categoryId: "", priority: 2, description: "Bicicleta", link: null, imageUrl: null,
    isActive: true, createdAt: "2026-01-01T12:00:00Z", targetMonth: null, startMonth: null, status: "active",
    completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null,
    movements: [{ id: "m1", walletId: fixtureWallet.id, amount: 600, date: "2026-01-02", note: null }],
};
const snapshot = createFinanceSnapshot([fixtureWallet], [fixtureCard], [], null, [], [], [], [], [], [], [goal], []);
const base = { snapshot, date: "2026-11-26", now: "2026-11-26T12:00:00Z" };

function created(result: ReturnType<typeof buildGoalCompletion>) {
    return result.transactions.map((transaction) => {
        const group = result.transactionGroups.find((item) => item.id === transaction.groupId);
        return { type: group?.type, amount: transaction.amount, goalId: transaction.goalId ?? null, source: group?.sourceWalletId, card: group?.creditCardId ?? null, id: transaction.id };
    });
}

describe("buildGoalCompletion", () => {
    it("pago pela carteira → só a despesa, sem marcar a meta nem transferir", () => {
        const result = buildGoalCompletion({ ...base, goal, paidAmount: 700, payment: { kind: "wallet", walletId: fixtureWallet.id } });
        const rows = created(result);
        expect(rows).toMatchObject([{ type: "expense", amount: 700, goalId: null, source: fixtureWallet.id }]);
        const completed = result.wishItems.find((item) => item.id === "goal-1");
        expect(completed).toMatchObject({ status: "completed", paidAmount: 700, completedAt: base.now, completionTransactionId: rows[0].id });
        // Os movimentos ficam como histórico; o banco libera as reservas de metas concluídas.
        expect(completed?.movements).toEqual(goal.movements);
    });

    it("pago no cartão → só o gasto no cartão", () => {
        const result = buildGoalCompletion({ ...base, goal, paidAmount: 600, payment: { kind: "creditCard", creditCardId: fixtureCard.id } });
        const rows = created(result);
        expect(rows).toMatchObject([{ type: "expense", amount: 600, goalId: null, card: fixtureCard.id }]);
        expect(result.transactions[0].invoiceId).toBeTruthy();
    });

    it("rejeita valor pago zerado", () => {
        expect(() => buildGoalCompletion({ ...base, goal, paidAmount: 0, payment: { kind: "wallet", walletId: fixtureWallet.id } })).toThrow("Informe o valor pago.");
    });
});

describe("goalIdOfTransaction", () => {
    const completed: WishItem = { ...goal, status: "completed", completionTransactionId: "tx-buy" };
    it("usa a meta marcada ou a compra que concluiu a meta", () => {
        expect(goalIdOfTransaction({ id: "tx-1", goalId: "goal-9" }, [completed])).toBe("goal-9");
        expect(goalIdOfTransaction({ id: "tx-buy", goalId: null }, [completed])).toBe("goal-1");
        expect(goalIdOfTransaction({ id: "tx-2", goalId: null }, [completed])).toBeNull();
    });
});
