import { describe, expect, it, vi } from "vitest";
import type { LedgerEntry } from "../../../context/finance/domainTypes";
import { fixtureWallet } from "../../../context/finance/financeTestFixtures";
import { buildBalanceTimeline } from "./planningAccountReports";

vi.stubEnv("TZ", "America/Sao_Paulo");

const month = (monthKey: string) => ({ monthKey, label: monthKey, shortLabel: monthKey }) as Parameters<typeof buildBalanceTimeline>[0][number];
const entry = (createdAt: string, balanceAfter: number) => ({ walletId: fixtureWallet.id, createdAt, balanceAfter }) as LedgerEntry;

describe("buildBalanceTimeline", () => {
    it("agrupa pelo mês local: 31/10 às 23h30 em São Paulo (02h30 UTC de novembro) fecha outubro", () => {
        const localOctober = new Date(2026, 9, 31, 23, 30).toISOString();
        expect(localOctober.startsWith("2026-11-01T")).toBe(true);
        const timeline = buildBalanceTimeline([month("2026-10"), month("2026-11")], [fixtureWallet], [entry(localOctober, 750)]);
        expect(timeline.find((point) => point.monthKey === "2026-10")?.balance).toBe(750);
    });
    it("mantém o saldo anterior até o mês local do lançamento seguinte", () => {
        const firstOfNovember = new Date(2026, 10, 1, 0, 10).toISOString();
        const timeline = buildBalanceTimeline([month("2026-10"), month("2026-11")], [fixtureWallet], [entry(firstOfNovember, 500)]);
        expect(timeline.find((point) => point.monthKey === "2026-10")?.balance).toBe(fixtureWallet.initialBalance);
        expect(timeline.find((point) => point.monthKey === "2026-11")?.balance).toBe(500);
    });
});
