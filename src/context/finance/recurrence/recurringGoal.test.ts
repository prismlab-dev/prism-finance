import { describe, expect, it } from "vitest";
import { fixtureGroup, fixtureSnapshot } from "../financeTestFixtures";
import type { FinanceSnapshot, WishItem } from "../domainTypes";
import { updateTransactionSeriesSnapshot } from "../transactionSeries/updateTransactionSeriesSnapshot";
import { materializeOccurrence } from "./materializeOccurrence";
import { materializeSeriesHorizon } from "./materializeSeriesHorizon";
import { occurrenceId } from "./projectOccurrences";
import { requireRecurrenceRule } from "./rule";

const now = "2026-03-05T12:00:00.000Z";
const goal = (id: string): WishItem => ({
    id, userId: null, value: 600, categoryId: "", priority: 2, description: id, link: null, imageUrl: null, isActive: true,
    createdAt: now, targetMonth: null, startMonth: null, status: "active", completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null, movements: [],
});
const group = fixtureGroup({ transactionMode: "recurring", recurrenceRule: requireRecurrenceRule({ anchorDate: "2026-01-10", amount: 100, end: { type: "count", count: 6 } }) });
const snapshot: FinanceSnapshot = { ...fixtureSnapshot([group], []), wishItems: [goal("goal-1"), goal("goal-far")] };
const id = (number: number) => occurrenceId(group.id, number);

describe("meta em série recorrente", () => {
    // Metas não marcam mais transações (054): editar a série não grava meta em nenhuma ocorrência.
    it("editar a série não marca ocorrências com meta", () => {
        const selected = materializeOccurrence(snapshot, id(3));
        const edited = updateTransactionSeriesSnapshot({ snapshot: selected, transactionId: id(3), draft: { goalId: "goal-1" }, scope: "this_and_next", now, wasProjected: true }).snapshot;
        const stored = materializeSeriesHorizon(edited, "2026-03-05").transactions;
        expect(stored.filter((item) => item.occurrenceNumber! >= 3).map((item) => item.goalId ?? null)).toEqual([null, null, null, null]);
        expect(stored.filter((item) => item.occurrenceNumber! < 3).map((item) => item.goalId ?? null)).toEqual([null, null]);
    });

    it("ocorrência materializada de regra antiga com meta não leva a meta", () => {
        const rule = { ...group.recurrenceRule!, goalId: "goal-far" };
        const stale = { ...snapshot, transactionGroups: [{ ...group, recurrenceRule: rule }] };
        expect(materializeOccurrence(stale, id(2)).transactions[0].goalId ?? null).toBeNull();
    });
});
