import type { ChartData } from "chart.js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { toTransactionList } from "../../../../context/finance/financeCore";
import { fixtureGroup, fixtureTransaction } from "../../../../context/finance/financeTestFixtures";
import { BalancoMensal } from "./BalancoMensal";

const { renderLine } = vi.hoisted(() => ({
    renderLine: vi.fn<({ data }: { data: ChartData<"line", (number | null)[]> }) => null>(() => null),
}));

vi.mock("react-chartjs-2", () => ({ Line: renderLine }));
vi.mock("../../../../context/FinanceContext", () => ({ useFinanceTransactions: () => [] }));

afterEach(() => vi.useRealTimers());

it("mostra os pontos de receita e despesa quando a linha só tem o primeiro dia do mês", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 1, 12));
    const paid = fixtureTransaction({ scheduledDate: "2026-11-01", paidAt: new Date().toISOString(), status: "paid" });
    const [spending] = toTransactionList([paid], [fixtureGroup()], [], [], [], []);
    const income = { ...spending, id: "income", type: "income" as const, value: 150 };

    renderToStaticMarkup(<BalancoMensal transactions={[spending, income]} />);

    expect(renderLine.mock.lastCall?.[0].data.datasets).toMatchObject([
        { data: [150, ...Array(29).fill(null)], pointRadius: 3 },
        { data: [100, ...Array(29).fill(null)], pointRadius: [3, ...Array(29).fill(3)] },
    ]);
});
