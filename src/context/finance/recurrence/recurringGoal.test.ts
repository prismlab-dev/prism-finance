import { describe, expect, it } from "vitest";
import { fixtureGroup, fixtureSnapshot, fixtureWallet } from "../financeTestFixtures";
import type { FinanceSnapshot, WishItem } from "../domainTypes";
import { updateTransactionSeriesSnapshot } from "../transactionSeries/updateTransactionSeriesSnapshot";
import { materializeOccurrence } from "./materializeOccurrence";
import { materializeSeriesHorizon } from "./materializeSeriesHorizon";
import { occurrenceId } from "./projectOccurrences";
import { requireRecurrenceRule } from "./rule";

const now = "2026-03-05T12:00:00.000Z";
const goal = (id: string, walletId: string): WishItem => ({
    id, userId: null, value: 600, categoryId: "", priority: 2, description: id, link: null, imageUrl: null, isActive: true,
    createdAt: now, targetMonth: null, walletId, status: "active", completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null,
});
const group = fixtureGroup({ transactionMode: "recurring", recurrenceRule: requireRecurrenceRule({ anchorDate: "2026-01-10", amount: 100, end: { type: "count", count: 6 } }) });
const snapshot: FinanceSnapshot = { ...fixtureSnapshot([group], []), wishItems: [goal("goal-1", fixtureWallet.id), goal("goal-far", "wallet-other")] };
const id = (number: number) => occurrenceId(group.id, number);

describe("meta em série recorrente", () => {
    it("editar a meta da série vale para ocorrências ainda projetadas", () => {
        const selected = materializeOccurrence(snapshot, id(3));
        const edited = updateTransactionSeriesSnapshot({ snapshot: selected, transactionId: id(3), draft: { goalId: "goal-1" }, scope: "this_and_next", now, wasProjected: true }).snapshot;
        const stored = materializeSeriesHorizon(edited, "2026-03-05").transactions;
        expect(stored.filter((item) => item.occurrenceNumber! >= 3).map((item) => item.goalId)).toEqual(["goal-1", "goal-1", "goal-1", "goal-1"]);
        expect(stored.filter((item) => item.occurrenceNumber! < 3).map((item) => item.goalId ?? null)).toEqual([null, null]);
    });

    it("ocorrência materializada não leva meta de outra carteira", () => {
        const rule = { ...group.recurrenceRule!, goalId: "goal-far" };
        const stale = { ...snapshot, transactionGroups: [{ ...group, recurrenceRule: rule }] };
        expect(materializeOccurrence(stale, id(2)).transactions[0].goalId ?? null).toBeNull();
    });
});
