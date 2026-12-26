import { afterEach, describe, expect, it, vi } from "vitest";
import { createLedgerEntriesForPaidTransaction, normalizeCreditCardInvoice, normalizePlanningState, toTransactionList } from "../../../context/finance/financeCore";
import { fixtureCard, fixtureGroup, fixtureSnapshot, fixtureTransaction, fixtureWallet } from "../../../context/finance/financeTestFixtures";
import type { Transaction } from "../../../context/FinanceContext";
import type { InheritedExpenseItem } from "./planningTimelineTypes";
import { buildTimelineProjection, remainingBudgetAmount, resolvePlanningMonthKey, clampPlanningMonthKey } from "./planningTimelineUtils";

afterEach(() => vi.useRealTimers());

function project(scheduledDate: string, paidAt: string | null, isNonCashSettlement = false) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
    const group = fixtureGroup();
    const stored = fixtureTransaction({ scheduledDate, paidAt, status: paidAt ? "paid" : "pending" });
    const transaction = toTransactionList([stored], [group], [], [], [], [])[0];
    return buildTimelineProjection({
        wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [],
        transactions: [{ ...transaction, isNonCashSettlement }],
        ledgerEntries: isNonCashSettlement ? [] : createLedgerEntriesForPaidTransaction(stored, group),
        wishItems: [], planning: fixtureSnapshot().planning, monthsToShow: 3,
    });
}

describe("planning cash timeline", () => {
    it("does not subtract a payment again when it already reduced the opening balance", () => {
        const result = project("2026-02-20", "2026-01-25T12:00:00Z");
        expect(result.openingBalance).toBe(900);
        expect(result.months[0].walletSpendings).toBe(0);
        expect(result.months[0].currentAccumulated).toBe(900);
    });

    it("includes an overdue transaction in the month it was actually paid", () => {
        const result = project("2026-01-20", "2026-02-10T12:00:00Z");
        expect(result.openingBalance).toBe(1000);
        expect(result.months[0].walletSpendings).toBe(100);
        expect(result.months[0].currentAccumulated).toBe(900);
    });

    it("shows past months before the current one without shifting the current opening balance", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const group = fixtureGroup();
        const stored = fixtureTransaction({ scheduledDate: "2026-01-20", paidAt: "2026-01-20T12:00:00Z", status: "paid" });
        const transaction = toTransactionList([stored], [group], [], [], [], [])[0];
        const result = buildTimelineProjection({
            wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [], transactions: [transaction],
            ledgerEntries: createLedgerEntriesForPaidTransaction(stored, group),
            wishItems: [], planning: fixtureSnapshot().planning, monthsToShow: 3, pastMonthsToShow: 3,
        });
        expect(result.months.map((month) => month.monthKey).slice(0, 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
        expect(result.months[0].openingMonthBalance).toBe(1000);
        expect(result.months[3].isCurrentMonth).toBe(true);
        expect(result.months[3].openingMonthBalance).toBe(900);
    });

    it("keeps pending expenses on their scheduled month", () => {
        expect(project("2026-02-20", null).months[0].walletSpendings).toBe(100);
    });

    it("excludes manual invoice settlement without wallet movement", () => {
        const result = project("2026-02-20", "2026-02-20T12:00:00Z", true);
        expect(result.months[0].inheritedItems).toEqual([]);
        expect(result.months[0].currentAccumulated).toBe(1000);
    });

    it("reserves the simulated budget headroom in the month balance", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const result = buildTimelineProjection({
            wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [], transactions: [], ledgerEntries: [],
            wishItems: [], planning: fixtureSnapshot().planning, monthsToShow: 3,
            budgetItemsByMonth: new Map([["2026-03", [{ budgetId: "b1", label: "Mercado", amount: 250 }]]]),
        });
        expect(result.months[0].simulatedExpenses).toBe(0);
        expect(result.months[1].simulatedExpenses).toBe(250);
        expect(result.months[1].currentAccumulated).toBe(750);
    });
});

describe("planning installment projection", () => {
    it("splits an installment expense across consecutive months, keeping the series id", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const planning = normalizePlanningState({
            simulatedExpenses: [{ id: "tv", monthKey: "2026-03", description: "TV", amount: 100, installmentCount: 3, createdAt: "2026-02-01T00:00:00Z" }],
        });
        const result = buildTimelineProjection({
            wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [], transactions: [], ledgerEntries: [],
            wishItems: [], planning, monthsToShow: 6,
        });
        const items = result.months.map((month) => month.simulatedExpenseItems.map(({ id, amount, installmentNumber }) => ({ id, amount, installmentNumber })));
        expect(items.slice(0, 5)).toEqual([
            [],
            [{ id: "tv", amount: 33.34, installmentNumber: 1 }],
            [{ id: "tv", amount: 33.33, installmentNumber: 2 }],
            [{ id: "tv", amount: 33.33, installmentNumber: 3 }],
            [],
        ]);
        expect(result.months[1].simulatedExpenses).toBe(33.34);
    });
});

describe("planning invoice month override", () => {
    it("charges the invoice in the overridden month instead of its due month", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const invoice = normalizeCreditCardInvoice({ id: "inv", creditCardId: fixtureCard.id, cycleKey: "2026-03", dueDate: "2026-03-17", totalAmount: 500 }, new Set([fixtureCard.id]));
        const project = (invoiceMonthOverrides: Record<string, string>) =>
            buildTimelineProjection({
                wallets: [fixtureWallet], creditCards: [fixtureCard], creditCardInvoices: [invoice], transactions: [], ledgerEntries: [],
                wishItems: [], planning: normalizePlanningState({ invoiceMonthOverrides }), monthsToShow: 6,
            }).months;

        expect(project({}).slice(0, 4).map((month) => month.invoiceSpendings)).toEqual([0, 500, 0, 0]);
        const moved = project({ inv: "2026-04" });
        expect(moved.slice(0, 4).map((month) => month.invoiceSpendings)).toEqual([0, 0, 500, 0]);
        // Fantasma no mês do vencimento, fora dos totais.
        expect(moved[1].movedInvoiceItems.map(({ invoiceId, movedToMonthKey, amount }) => ({ invoiceId, movedToMonthKey, amount }))).toEqual([
            { invoiceId: "inv", movedToMonthKey: "2026-04", amount: 500 },
        ]);
        expect(moved[1].inheritedItems).toEqual([]);
        expect(moved[2].movedInvoiceItems).toEqual([]);
    });
});

describe("horizonte de links do Planejamento", () => {
    it("limita ?month= a 10 anos e ignora meses passados ou inválidos", () => {
        expect(resolvePlanningMonthKey("2026-12", "2026-11")).toBe("2026-12");
        expect(resolvePlanningMonthKey("9999-12", "2026-11")).toBe("2036-10");
        expect(resolvePlanningMonthKey("2026-10", "2026-11")).toBeNull();
        expect(resolvePlanningMonthKey("2026-13", "2026-11")).toBeNull();
        expect(["2020-01", "2026-10", "9999-12"].map((key) => clampPlanningMonthKey(key, "2026-11", 3))).toEqual(["2026-08", "2026-10", "2036-10"]);
    });

    it("não constrói milhares de meses para um mês fixado distante", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const projection = buildTimelineProjection({
            wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [], transactions: [], ledgerEntries: [],
            wishItems: [], planning: fixtureSnapshot().planning, monthsToShow: 3, pinnedMonthKey: "9999-12",
        });
        expect(projection.months).toHaveLength(120);
    });
});

describe("linha do tempo com equipe", () => {
    it("conta só a minha parte e ignora o repasse", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const base = toTransactionList([fixtureTransaction({ scheduledDate: "2026-02-20", status: "pending", paidAt: null })], [fixtureGroup()], [], [], [], [])[0];
        const month = buildTimelineProjection({
            wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [], ledgerEntries: [], wishItems: [], planning: fixtureSnapshot().planning, monthsToShow: 3,
            transactions: [
                { ...base, id: "receita", type: "income", value: 420, ownValue: 140 },
                { ...base, id: "repasse", type: "spending", value: -140, ownValue: 0 },
            ],
        }).months[0];
        expect([month.originalIncome, month.inheritedExpenses, month.originalMonthBalance]).toEqual([140, 0, 140]);
    });
});

describe("fatura com compra dividida", () => {
    it("sai inteira e a parte dos outros volta como entrada", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-02-15T12:00:00Z"));
        const base = toTransactionList([fixtureTransaction({ scheduledDate: "2026-02-20", status: "pending", paidAt: null })], [fixtureGroup()], [], [], [], [])[0];
        const month = buildTimelineProjection({
            wallets: [fixtureWallet], creditCards: [], creditCardInvoices: [], ledgerEntries: [], wishItems: [], planning: fixtureSnapshot().planning, monthsToShow: 3,
            transactions: [{ ...base, type: "spending", value: -300, othersShare: 200, paymentForInvoiceId: "fatura" }],
        }).months[0];
        expect([Math.abs(month.inheritedExpenses), month.originalIncome]).toEqual([300, 200]);
    });
});

describe("remainingBudgetAmount", () => {
    const spending = (id: string, value: number, invoiceId: string | null = null) => ({ id, value, invoiceId }) as Transaction;
    const item = (overrides: Partial<InheritedExpenseItem>): InheritedExpenseItem => ({ id: "x", source: "transaction", label: "", amount: 0, iconName: null, isDisabled: false, ...overrides });

    it("abate do teto só as despesas do orçamento ativas no mês, inclusive as que caem numa fatura ativa", () => {
        const inherited = [
            item({ transactionId: "mercado-1" }),
            item({ transactionId: "mercado-2", isDisabled: true }),
            item({ source: "invoice", invoiceId: "fatura-mar" }),
        ];
        const result = remainingBudgetAmount(600, [spending("mercado-1", 150), spending("mercado-2", 80), spending("cartao", 120.5, "fatura-mar"), spending("fora", 999)], inherited);
        expect(result).toBe(329.5);
    });

    it("numa compra dividida abate só a minha parte", () => {
        const split = { ...spending("a", 300), ownValue: 100 };
        expect(remainingBudgetAmount(600, [split], [item({ transactionId: "a" })])).toBe(500);
    });

    it("não fica negativo quando as despesas passam do teto", () => {
        expect(remainingBudgetAmount(100, [spending("a", 150)], [item({ transactionId: "a" })])).toBe(0);
    });
});
