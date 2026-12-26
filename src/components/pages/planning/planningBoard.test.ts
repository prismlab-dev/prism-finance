import { afterEach, describe, expect, it, vi } from "vitest";
import { fixtureGroup, fixtureSnapshot, fixtureTransaction, fixtureWallet } from "../../../context/finance/financeTestFixtures";
import { toTransactionList } from "../../../context/finance/transactionList";
import type { PlanningState, Transaction } from "../../../context/FinanceContext";
import { buildPlanningBoard, type PlanningBoardBudget } from "./planningBoard";
import { getIgnoredTables, isSimulatedExpenseDisabled, toggleSimulatedExpenseKey } from "./planningTables";
import { buildTimelineProjection } from "./planningTimelineUtils";

afterEach(() => vi.useRealTimers());

function project(planning: Partial<PlanningState>) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
    const base = toTransactionList([fixtureTransaction({ scheduledDate: "2026-02-20", status: "pending", paidAt: null })], [fixtureGroup()], [], [], [], [])[0];
    const spending: Transaction = { ...base, id: "mercado", type: "spending", value: 300 };
    const month = buildTimelineProjection({
        wallets: [fixtureWallet],
        creditCards: [],
        creditCardInvoices: [],
        ledgerEntries: [],
        wishItems: [],
        transactions: [spending, { ...base, id: "salario", type: "income", value: 1000 }],
        planning: { ...fixtureSnapshot().planning, ...planning },
        monthsToShow: 3,
        budgetItemsByMonth: new Map([["2026-02", [{ budgetId: "b", label: "Mercado", amount: 500 }]]]),
        budgetSpendingByMonth: new Map([["2026-02", new Map([["b", [spending]]])]]),
    }).months[0];
    const budget: PlanningBoardBudget = { budgetId: "b", label: "Mercado", cap: 500, active: true, spending: [spending], iconName: "shopping-cart", color: "#ff0" };
    const extras = { installmentsByTransactionId: new Map([["mercado", { done: 2, total: 5 }]]), goalPercentById: new Map(), cardByInvoiceId: new Map(), routeByTransactionId: new Map() };
    return { month, board: buildPlanningBoard(month, [budget], extras) };
}

describe("tabela ignorada no mês", () => {
    it("tira a tabela da conta, mantém a escolha de cada item e o orçamento deixa de abater", () => {
        const counted = project({});
        expect(counted.month.currentMonthBalance).toBe(1000 - 300 - 200);
        expect(counted.board.budgets?.rows[0].amount).toBe(200);
        expect(counted.board.expense?.rows[0].badge?.title).toBe("Orçamento Mercado");
        expect(counted.board.expense?.rows[0].ring).toMatchObject({ done: 2, total: 5, segmented: true });
        expect(counted.board.budgets?.rows[0].ring).toMatchObject({ done: 300, total: 500 });

        const ignored = project({ ignoredPlanningTables: ["2026-02:expense"] });
        expect(ignored.month.currentMonthBalance).toBe(1000 - 500);
        expect(ignored.board.expense).toMatchObject({ ignored: true, total: 300, activeCount: 1 });
        expect(ignored.board.budgets?.rows[0].amount).toBe(500);

        const otherMonth = project({ ignoredPlanningTables: ["2026-03:expense"] });
        expect(otherMonth.month.currentMonthBalance).toBe(500);
    });

    it("lê só as chaves do mês pedido", () => {
        expect(getIgnoredTables(["2026-02:income", "2026-03:goals"], "2026-02")).toEqual(new Set(["income"]));
    });
});

describe("parcela simulada desligada por mês", () => {
    const expense = { id: "e", monthKey: "2026-02", installmentCount: 3 };

    it("desliga só o mês tocado", () => {
        const disabled = new Set(toggleSimulatedExpenseKey([], expense, "2026-03"));
        expect([isSimulatedExpenseDisabled(disabled, "e", "2026-02"), isSimulatedExpenseDisabled(disabled, "e", "2026-03")]).toEqual([false, true]);
    });

    it("converte o desligamento antigo, por id, nos demais meses", () => {
        expect(toggleSimulatedExpenseKey(["e"], expense, "2026-03")).toEqual(["e:2026-02", "e:2026-04"]);
    });
});
