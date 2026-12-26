import { describe, expect, it } from "vitest";
import type { LedgerEntry } from "../../../context/finance/domainTypes";
import { fixtureWallet } from "../../../context/finance/financeTestFixtures";
import { buildBalanceTimeline } from "./planningAccountReports";
import { buildReportsDataset } from "./planningReportsUtils";

function reportMonths(startMonth: string, endMonth: string) {
    return buildReportsDataset({ startMonth, endMonth }, [], [], { walletIds: [fixtureWallet.id], creditCardIds: [] }).monthReports;
}

describe("histórico de saldo", () => {
    it("usa o mês local do lançamento no saldo final e no início do histórico", () => {
        // Escolhe um timestamp cujo mês escrito difere do mês local, inclusive em UTC.
        const isAtOrEastOfUtc = new Date(2026, 0, 31).getTimezoneOffset() <= 0;
        const createdAt = isAtOrEastOfUtc ? "2026-01-31T23:30:00-12:00" : "2026-02-01T00:30:00+14:00";
        const firstLocalMonth = isAtOrEastOfUtc ? "2026-02" : "2026-01";
        const entry: LedgerEntry = {
            id: "ledger",
            walletId: fixtureWallet.id,
            transactionId: "transaction",
            invoiceId: null,
            amount: 100,
            balanceAfter: 1100,
            description: "Recebimento",
            createdAt,
        };

        const timeline = buildBalanceTimeline(reportMonths("2026-01", "2026-02"), [fixtureWallet], [entry]);
        expect(timeline.map((point) => point.balance)).toEqual([isAtOrEastOfUtc ? 1000 : 1100, 1100]);

        const withLeadMonths = buildBalanceTimeline(reportMonths("2026-03", "2026-03"), [fixtureWallet], [entry]);
        expect(withLeadMonths[0]).toMatchObject({ monthKey: firstLocalMonth, balance: 1100 });
    });
});
