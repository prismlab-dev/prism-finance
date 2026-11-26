import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { useFinanceTransactions } from "../../../context/FinanceContext";
import { fixtureGroup, fixtureTransaction, fixtureWallet } from "../../../context/finance/financeTestFixtures";
import { toTransactionList } from "../../../context/finance/financeCore";
import { getLocalTodayDate } from "../../../lib/localDate";
import { BalancoMensal } from "../../pages/home/charts/BalancoMensal";
import { useHeaderAmounts } from "./useHeaderAmounts";

vi.mock("../../../context/FinanceContext", () => ({
    useFinanceCreditCardInvoices: () => [],
    useFinanceGoalBalances: () => new Map(),
    useFinanceGoalSettings: () => ({ headerBalanceMode: "total" }),
    useFinanceSummary: () => ({ balance: 0 }),
    useFinanceTransactions: vi.fn(),
    useFinanceWallets: () => [fixtureWallet],
    useFinanceWishItems: () => [],
}));

function HeaderTotals() {
    const { receitas, despesas } = useHeaderAmounts();
    return <output>{receitas}/{despesas}</output>;
}

function makePaidTransaction() {
    const date = getLocalTodayDate();
    const group = fixtureGroup();
    const transaction = fixtureTransaction({ scheduledDate: date, paidAt: new Date().toISOString(), status: "paid" });
    return toTransactionList([transaction], [group], [], [], [], [])[0];
}

describe("totais do dashboard", () => {
    it("exclui acertos de equipe da receita do cabeçalho e do balanço mensal", () => {
        const income = { ...makePaidTransaction(), type: "income" as const, value: 100 };
        const settlement = { ...income, id: "settlement", systemKind: "team_settlement" as const, value: 40 };
        vi.mocked(useFinanceTransactions).mockReturnValue([income, settlement]);

        expect(renderToStaticMarkup(<HeaderTotals />)).toContain(">100/0<");
        expect(renderToStaticMarkup(<BalancoMensal />)).toContain("+ R$ 100,00");
    });

    it("conta pagamentos de fatura com carteira e ignora baixas sem débito", () => {
        const payment = { ...makePaidTransaction(), type: "spending" as const, systemKind: "invoice_payment" as const, value: 50 };
        const manualClose = { ...payment, id: "manual-close", inWallet: "", isNonCashSettlement: true, value: 90 };
        vi.mocked(useFinanceTransactions).mockReturnValue([payment, manualClose]);

        expect(renderToStaticMarkup(<HeaderTotals />)).toContain(">0/50<");
    });
});

describe("data efetiva no cabeçalho", () => {
    it("conta a conta agendada no mês anterior e paga neste mês pela data de pagamento", () => {
        const today = getLocalTodayDate();
        const [year, month] = today.split("-").map(Number);
        const previousMonth = new Date(year, month - 2, 10);
        const scheduled = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, "0")}-10`;
        const paidLate = { ...makePaidTransaction(), type: "spending" as const, date: scheduled, value: 70 };
        const paidEarlyForLastMonth = { ...paidLate, id: "early", date: today, meta: { ...paidLate.meta, atualizado_em: previousMonth.toISOString() }, value: 30 };
        vi.mocked(useFinanceTransactions).mockReturnValue([paidLate, paidEarlyForLastMonth]);

        expect(renderToStaticMarkup(<HeaderTotals />)).toContain(">0/70<");
    });
});
