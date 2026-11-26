import { afterEach, describe, expect, it } from "vitest";
import { fixtureCard, fixtureGroup, fixtureSnapshot, fixtureTransaction } from "../financeTestFixtures";
import type { FinanceSnapshot, TransactionDraft, TransactionSeriesScope } from "../domainTypes";
import { updateTransactionSeriesSnapshot } from "../transactionSeries/updateTransactionSeriesSnapshot";
import { occurrenceId, projectOccurrences } from "./projectOccurrences";
import { materializeOccurrence } from "./materializeOccurrence";
import { requireRecurrenceRule } from "./rule";

const now = "2026-03-05T12:00:00.000Z";
const rule = requireRecurrenceRule({ anchorDate: "2026-01-31", amount: 100, end: { type: "count", count: 6 } });
const group = fixtureGroup({ transactionMode: "recurring", recurrenceRule: rule });
const id = (number: number) => occurrenceId(group.id, number);
function project(snapshot: FinanceSnapshot) {
    return projectOccurrences({ groups: snapshot.transactionGroups, transactions: snapshot.transactions, transactionTags: snapshot.transactionTags,
        creditCards: snapshot.creditCards, period: { startDate: "2026-01-01", endDate: "2027-12-31" } }).transactions
        .sort((a, b) => a.occurrenceNumber! - b.occurrenceNumber!);
}
function edit(snapshot: FinanceSnapshot, number: number, scope: TransactionSeriesScope, draft: TransactionDraft, at = now) {
    return updateTransactionSeriesSnapshot({ snapshot: materializeOccurrence(snapshot, id(number)), transactionId: id(number), scope, draft,
        wasProjected: !snapshot.transactions.some((item) => item.id === id(number)), now: at, createGroupId: () => "revision" }).snapshot;
}

describe("recurring series edits", () => {
    const originalTz = process.env.TZ;
    afterEach(() => { process.env.TZ = originalTz; });

    it("drops stored editable occurrences beyond a shortened end and keeps paid history", () => {
        const rows = [3, 4, 5, 6].map((number) => fixtureTransaction({ id: id(number), occurrenceNumber: number,
            scheduledDate: project(fixtureSnapshot([group], [])).find((item) => item.occurrenceNumber === number)!.scheduledDate,
            status: number === 4 ? "paid" : "pending", paidAt: number === 4 ? now : null }));
        const updated = edit(fixtureSnapshot([group], rows), 1, "all", { recurrenceRule: { end: { type: "count", count: 2 } } });
        expect(updated.transactions.map((item) => item.occurrenceNumber)).toEqual([4]);
        expect(project(updated).map((item) => item.occurrenceNumber)).toEqual([1, 2, 4]);
    });

    it("keeps the rule day for later occurrences when only metadata changes from a clamped date", () => {
        const updated = edit(fixtureSnapshot([group], []), 2, "this_and_next", { description: "Novo" });
        expect(project(updated).map((item) => item.scheduledDate)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30"]);
        expect(updated.transactionGroups.filter((item) => item.title === "Novo")).not.toHaveLength(0);
    });

    it("stores the invoice chosen for a projected card occurrence on a series edit", () => {
        const cardGroup = { ...group, sourceWalletId: null, creditCardId: fixtureCard.id };
        const chosen = `invoice-${fixtureCard.id}-2026-04`;
        const updated = edit(fixtureSnapshot([cardGroup], []), 2, "all", { invoiceId: chosen, commitment: "forecast" });
        expect(updated.transactions.find((item) => item.id === id(2))).toMatchObject({ invoiceId: chosen, commitment: "forecast" });
    });

    it("excludes the canonical slot when a moved occurrence becomes a single transaction", () => {
        const moved = edit(fixtureSnapshot([group], []), 2, "single", { scheduledDate: "2026-04-03" });
        const converted = edit(moved, 2, "single", { transactionMode: "single" });
        expect(converted.transactionGroups.find((item) => item.id === group.id)?.recurrenceRule?.excludedDates).toEqual(["2026-02-28"]);
        expect(project(converted).filter((item) => item.isProjected).map((item) => item.occurrenceNumber)).toEqual([1, 3, 4, 5, 6]);
    });

    it("uses the São Paulo business date to confirm a card occurrence", () => {
        process.env.TZ = "UTC";
        const cardRule = requireRecurrenceRule({ anchorDate: "2026-01-01", amount: 100, end: { type: "count", count: 6 } });
        const cardGroup = { ...group, sourceWalletId: null, creditCardId: fixtureCard.id, recurrenceRule: cardRule };
        expect(() => edit(fixtureSnapshot([cardGroup], []), 5, "single", { commitment: "posted" }, "2026-05-01T02:00:00Z"))
            .toThrow("Confirme a cobrança a partir da data prevista.");
        expect(() => edit(fixtureSnapshot([cardGroup], []), 5, "single", { commitment: "posted" }, "2026-05-01T04:00:00Z")).not.toThrow();
    });
});
