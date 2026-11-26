import { describe, expect, it } from "vitest";
import { createFinanceSnapshot, normalizeWallet } from "../financeCore";
import { fixtureCard, fixtureWallet } from "../financeTestFixtures";
import type { WishItem } from "../domainTypes";
import { buildGoalCompletion, goalIdOfTransaction } from "./goalCompletion";

const goalWallet = normalizeWallet({ id: "wallet-goal", name: "Reserva", initialBalance: 0, createdAt: "2026-01-01T12:00:00Z" });
const goal: WishItem = {
    id: "goal-1", userId: null, value: 600, categoryId: "", priority: 2, description: "Bicicleta", link: null, imageUrl: null,
    isActive: true, createdAt: "2026-01-01T12:00:00Z", targetMonth: null, walletId: goalWallet.id, status: "active",
    completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null,
};
const snapshot = createFinanceSnapshot([fixtureWallet, goalWallet], [fixtureCard], [], null, [], [], [], [], [], [], [goal], []);
const base = { snapshot, date: "2026-11-26", now: "2026-11-26T12:00:00Z" };

function created(result: ReturnType<typeof buildGoalCompletion>) {
    return result.transactions.map((transaction) => {
        const group = result.transactionGroups.find((item) => item.id === transaction.groupId);
        return { type: group?.type, amount: transaction.amount, goalId: transaction.goalId ?? null, source: group?.sourceWalletId,
            destination: group?.destinationWalletId ?? null, card: group?.creditCardId ?? null, id: transaction.id };
    });
}

describe("buildGoalCompletion", () => {
    it("pago 500 pela carteira da meta → só despesa de 500 com goalId", () => {
        const result = buildGoalCompletion({ ...base, goal, balance: 600, paidAmount: 500, payment: { kind: "wallet", walletId: goalWallet.id } });
        const rows = created(result);
        expect(rows).toMatchObject([{ type: "expense", amount: 500, goalId: "goal-1", source: goalWallet.id }]);
        const completed = result.wishItems.find((item) => item.id === "goal-1");
        expect(completed).toMatchObject({ status: "completed", paidAmount: 500, completedAt: base.now, completionTransactionId: rows[0].id });
    });

    it("pago 700 via carteira X → transferência 600 com goalId + despesa 700 em X sem goalId", () => {
        const result = buildGoalCompletion({ ...base, goal, balance: 600, paidAmount: 700, payment: { kind: "wallet", walletId: fixtureWallet.id } });
        const rows = created(result);
        expect(rows).toHaveLength(2);
        const transfer = rows.find((row) => row.type === "transfer");
        const expense = rows.find((row) => row.type === "expense");
        expect(transfer).toMatchObject({ amount: 600, goalId: "goal-1", source: goalWallet.id, destination: fixtureWallet.id });
        expect(expense).toMatchObject({ amount: 700, goalId: null, source: fixtureWallet.id });
        expect(result.wishItems.find((item) => item.id === "goal-1")?.completionTransactionId).toBe(expense?.id);
    });

    it("cartão pago 600 / guardado 600 → gasto no cartão + transferência 600 para refundWalletId", () => {
        const result = buildGoalCompletion({ ...base, goal, balance: 600, paidAmount: 600,
            payment: { kind: "creditCard", creditCardId: fixtureCard.id, refundWalletId: fixtureWallet.id } });
        const rows = created(result);
        expect(rows.find((row) => row.type === "expense")).toMatchObject({ amount: 600, goalId: null, card: fixtureCard.id });
        expect(result.transactions.find((transaction) => transaction.id === rows.find((row) => row.type === "expense")?.id)?.invoiceId).toBeTruthy();
        expect(rows.find((row) => row.type === "transfer")).toMatchObject({ amount: 600, goalId: "goal-1", source: goalWallet.id, destination: fixtureWallet.id });
    });

    it("pago 400 / guardado 600 via outra carteira → transferência 400", () => {
        const result = buildGoalCompletion({ ...base, goal, balance: 600, paidAmount: 400, payment: { kind: "wallet", walletId: fixtureWallet.id } });
        expect(created(result).find((row) => row.type === "transfer")).toMatchObject({ amount: 400, goalId: "goal-1" });
    });

    it("cartão com devolução para a própria carteira da meta → sem transferência", () => {
        const result = buildGoalCompletion({ ...base, goal, balance: 600, paidAmount: 600,
            payment: { kind: "creditCard", creditCardId: fixtureCard.id, refundWalletId: goalWallet.id } });
        expect(created(result)).toMatchObject([{ type: "expense", amount: 600, goalId: null, card: fixtureCard.id }]);
    });

    it("meta sem carteira → sem transferência", () => {
        const result = buildGoalCompletion({ ...base, goal: { ...goal, walletId: null }, balance: 0, paidAmount: 300, payment: { kind: "wallet", walletId: fixtureWallet.id } });
        expect(created(result)).toMatchObject([{ type: "expense", amount: 300, goalId: null }]);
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
