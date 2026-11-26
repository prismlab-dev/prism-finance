import { addMonthsToLocalDate, getBusinessTodayDate } from "../../../lib/localDate";
import { createLedgerEntriesForPaidTransaction, resolveTransactionBeneficiaryId, resolveTransactionCategoryId, resolveTransactionCreditCardId, resolveTransactionDestinationWalletId, resolveTransactionSourceWalletId, resolveTransactionTitle } from "../financeCore";
import type { StoredTransaction, TransactionGroup } from "../domainTypes";
import { buildPatchedMetadataGroup, goalIdForWallets, resolveDraft } from "../transactionSeries/draft";
import { monthDistance, recalculateGroupTotals, replaceTransactionTags } from "../transactionSeries/helpers";
import type { TransactionSeriesUpdateResult, UpdateTransactionSeriesSnapshotParams } from "../transactionSeries/updateTransactionSeriesSnapshot";
import { requireRecurrenceRule } from "./rule";
import { occurrenceDate } from "./projectOccurrences";
import { seriesChanges } from "./seriesChanges";
import { remapExcludedDates } from "./remapExcludedDates";
import type { RecurrenceRule } from "./types";

export function recurringOrdinal(transaction: StoredTransaction, group: TransactionGroup): number {
    const rule = requireRecurrenceRule(group.recurrenceRule);
    return transaction.occurrenceNumber ?? (rule.startNumber ?? 1) + Math.max(0, Math.floor(monthDistance(rule.anchorDate, transaction.scheduledDate) / rule.interval));
}

export function isConsolidatedOccurrence(transaction: StoredTransaction, group: TransactionGroup, today: string): boolean {
    return transaction.status === "paid" || Boolean(resolveTransactionCreditCardId(transaction, group) && transaction.commitment !== "forecast" && transaction.scheduledDate <= today);
}

function isBeyondEnd(rule: RecurrenceRule, number: number): boolean {
    return rule.end.type === "count" ? number > rule.end.count : rule.end.type === "until" && occurrenceDate(rule, number) > rule.end.date;
}

export function updateRecurringSeries(params: UpdateTransactionSeriesSnapshotParams): TransactionSeriesUpdateResult {
    const { snapshot, transactionId, draft, scope } = params;
    const selected = snapshot.transactions.find((item) => item.id === transactionId)!;
    const original = snapshot.transactionGroups.find((item) => item.id === selected.groupId)!;
    const originalRule = requireRecurrenceRule(original.recurrenceRule);
    const seriesId = originalRule.seriesId ?? original.id;
    const seriesGroups = snapshot.transactionGroups.filter((item) => (item.recurrenceRule?.seriesId ?? item.id) === seriesId);
    const groupsById = new Map(seriesGroups.map((item) => [item.id, item]));
    const selectedNumber = recurringOrdinal(selected, original);
    const resolved = resolveDraft(snapshot, selected, original, draft);
    const changes = seriesChanges(resolveDraft(snapshot, selected, original, {}), resolved);
    const today = getBusinessTodayDate(params.now ? new Date(params.now) : new Date());
    const now = params.now ?? new Date().toISOString();
    const dateChanged = resolved.scheduledDate !== selected.scheduledDate;
    const amountChanged = resolved.amount !== selected.amount;
    const affectedTransactionIds = new Set<string>();
    const financiallyAffectedTransactionIds = new Set<string>();
    const seriesScope = scope !== "single";
    const targetStart = scope === "all" ? 1 : selectedNumber;
    let nextGroups = snapshot.transactionGroups;
    let targetGroup = original;
    const bridgeGroups = new Map<number, TransactionGroup>();

    if (seriesScope) {
        if (changes.status === "paid") throw new Error("Registre o pagamento ou recebimento de cada ocorrência individualmente.");
        const defaults = resolveDraft(snapshot, { ...selected, amount: originalRule.amount, title: null, notes: originalRule.notes,
            categoryId: null, beneficiaryId: null, sourceWalletId: originalRule.sourceWalletId ?? null, destinationWalletId: originalRule.destinationWalletId ?? null,
            creditCardId: originalRule.creditCardId ?? null, goalId: originalRule.goalId ?? null }, original, changes);
        const activeSegments = seriesGroups.filter((item) => (item.recurrenceRule?.stopNumber ?? Infinity) >= (item.recurrenceRule?.startNumber ?? 1));
        const lastSegment = [...activeSegments].sort((a, b) => (b.recurrenceRule?.startNumber ?? 1) - (a.recurrenceRule?.startNumber ?? 1))[0] ?? original;
        const end = draft.recurrenceRule?.end ?? lastSegment.recurrenceRule!.end;
        const ends = changes.status === "skipped" || changes.status === "cancelled";
        // A segment takes its day from its anchor: starting on a clamped date (Feb 28 of a day-31 rule)
        // would move every later occurrence. Bridge those ordinals with one-occurrence segments instead.
        let mainStart = targetStart;
        const ruleDay = originalRule.anchorDate.slice(8);
        while (!dateChanged && !ends && mainStart < targetStart + 12 && occurrenceDate(originalRule, mainStart).slice(8) !== ruleDay) mainStart++;
        if (mainStart === targetStart + 12) mainStart = targetStart;
        const segment = (startNumber: number, stopNumber: number | undefined, id: string): TransactionGroup => {
            const anchorDate = dateChanged
                ? addMonthsToLocalDate(resolved.scheduledDate, (startNumber - selectedNumber) * originalRule.interval)
                : occurrenceDate(originalRule, startNumber);
            return {
                ...buildPatchedMetadataGroup(snapshot, original, defaults),
                id,
                sourceWalletId: defaults.sourceWalletId, destinationWalletId: defaults.destinationWalletId, creditCardId: defaults.creditCardId,
                recurrenceEndDate: null,
                recurrenceRule: requireRecurrenceRule({
                    ...originalRule, seriesId, startNumber, stopNumber, end,
                    anchorDate, amount: amountChanged ? resolved.amount : originalRule.amount,
                    excludedDates: remapExcludedDates(originalRule, anchorDate, startNumber),
                    notes: defaults.notes, tagIds: changes.tagIds ?? originalRule.tagIds,
                    sourceWalletId: defaults.sourceWalletId, destinationWalletId: defaults.destinationWalletId, creditCardId: defaults.creditCardId,
                    goalId: goalIdForWallets(snapshot, defaults.goalId, defaults.sourceWalletId, defaults.destinationWalletId),
                }),
                createdAt: now,
            };
        };
        targetGroup = segment(mainStart, ends ? targetStart - 1 : undefined, params.createGroupId?.() ?? `group-revision-${transactionId}-${now}`);
        for (let number = targetStart; number < mainStart; number++) bridgeGroups.set(number, segment(number, number, `${targetGroup.id}-${number}`));
        nextGroups = snapshot.transactionGroups.map((group) => groupsById.has(group.id)
            ? { ...group, recurrenceRule: { ...group.recurrenceRule!, seriesId, stopNumber: Math.min(group.recurrenceRule?.stopNumber ?? Infinity, targetStart - 1) } }
            : group).concat(targetGroup, ...bridgeGroups.values());
    } else if ((resolved.creditCardId === null && original.creditCardId) || (resolved.destinationWalletId === null && original.destinationWalletId)) {
        // Nullable row fields inherit routing. A non-projecting revision gives
        // this occurrence explicit routing while retaining its series identity.
        targetGroup = {
            ...buildPatchedMetadataGroup(snapshot, original, resolved),
            id: params.createGroupId?.() ?? `group-override-${transactionId}-${now}`,
            sourceWalletId: resolved.sourceWalletId, destinationWalletId: resolved.destinationWalletId, creditCardId: resolved.creditCardId,
            recurrenceRule: { ...originalRule, seriesId, anchorDate: resolved.scheduledDate, startNumber: selectedNumber, stopNumber: selectedNumber - 1,
                sourceWalletId: resolved.sourceWalletId, destinationWalletId: resolved.destinationWalletId, creditCardId: resolved.creditCardId },
            createdAt: now,
        };
        nextGroups = snapshot.transactionGroups.concat(targetGroup);
    }

    const nextTransactions = snapshot.transactions.flatMap((transaction): StoredTransaction[] => {
        const oldGroup = groupsById.get(transaction.groupId);
        if (!oldGroup) return [transaction];
        const number = recurringOrdinal(transaction, oldGroup);
        if ((!seriesScope && transaction.id !== selected.id) || (seriesScope && number < targetStart)) return [transaction];
        const invoice = snapshot.creditCardInvoices.find((item) => item.id === transaction.invoiceId);
        if (seriesScope && (isConsolidatedOccurrence(transaction, oldGroup, today) || (invoice?.paidAmount ?? 0) > 0)) {
            // Keep the complete historical group and occurrence untouched.
            return [transaction];
        }
        affectedTransactionIds.add(transaction.id);
        // A shortened series ends its editable stored occurrences too.
        if (seriesScope && isBeyondEnd(targetGroup.recurrenceRule!, number)) return [];
        if (seriesScope && params.wasProjected && transaction.id === selected.id && resolved.status === "pending" && resolved.commitment === selected.commitment
            // A chosen invoice is an occurrence override; reprojection would discard it.
            && resolved.invoiceId === selected.invoiceId) return [];
        const rowDraft = seriesScope
            ? resolveDraft(snapshot, transaction, oldGroup, transaction.id === selected.id && draft.commitment !== undefined ? { ...changes, commitment: resolved.commitment } : changes)
            : resolved;
        const status = seriesScope && transaction.status !== "pending" ? transaction.status : rowDraft.status;
        const scheduledDate = seriesScope
            ? dateChanged ? occurrenceDate(targetGroup.recurrenceRule!, number) : transaction.scheduledDate
            : resolved.scheduledDate;
        const sourceWalletId = rowDraft.sourceWalletId;
        const creditCardId = rowDraft.creditCardId;
        const invoiceRoutingChanged = dateChanged || creditCardId !== resolveTransactionCreditCardId(transaction, oldGroup);
        const invoiceId = transaction.id === selected.id ? resolved.invoiceId : invoiceRoutingChanged ? null : transaction.invoiceId;
        const changed: StoredTransaction = {
            ...transaction, groupId: (bridgeGroups.get(number) ?? targetGroup).id, occurrenceNumber: number,
            amount: seriesScope && !amountChanged ? transaction.amount : resolved.amount,
            scheduledDate, status, commitment: status === "paid" ? "posted" : rowDraft.commitment, paidAt: status === "paid" ? transaction.paidAt ?? now : null,
            invoiceId,
            title: rowDraft.title, notes: rowDraft.notes, categoryId: rowDraft.categoryId, beneficiaryId: rowDraft.beneficiaryId,
            sourceWalletId, destinationWalletId: rowDraft.destinationWalletId, creditCardId,
            goalId: goalIdForWallets(snapshot, rowDraft.goalId, sourceWalletId, rowDraft.destinationWalletId),
        };
        if (rowDraft.commitment === "posted" && transaction.commitment === "forecast" && resolved.creditCardId && scheduledDate > today) throw new Error("Confirme a cobrança a partir da data prevista.");
        const financialChange = transaction.commitment !== changed.commitment || transaction.amount !== changed.amount || transaction.scheduledDate !== changed.scheduledDate || transaction.status !== changed.status || transaction.invoiceId !== changed.invoiceId
            || resolveTransactionSourceWalletId(transaction, oldGroup) !== sourceWalletId || resolveTransactionCreditCardId(transaction, oldGroup) !== creditCardId
            || resolveTransactionDestinationWalletId(transaction, oldGroup) !== changed.destinationWalletId;
        if (financialChange && invoice && invoice.paidAmount > 0) throw new Error("Reverta o pagamento da fatura antes de alterar seus gastos.");
        if (creditCardId && status === "paid" && transaction.status !== "paid") throw new Error("Pague o cartão pela fatura.");
        if (financialChange) financiallyAffectedTransactionIds.add(transaction.id);
        // Avoid rewriting a historical individual row when nothing changed.
        if (!financialChange && resolveTransactionTitle(transaction, oldGroup) === resolved.title && resolveTransactionCategoryId(transaction, oldGroup) === resolved.categoryId
            && resolveTransactionBeneficiaryId(transaction, oldGroup) === resolved.beneficiaryId && transaction.notes === resolved.notes
            && (transaction.goalId ?? null) === changed.goalId && !seriesScope) return [transaction];
        return [changed];
    });
    const nextIds = new Set(nextTransactions.map((item) => item.id));
    const changedIds = new Set([...affectedTransactionIds].filter((id) => nextIds.has(id)));
    const replaceTags = seriesScope ? changes.tagIds !== undefined : draft.tagIds !== undefined;
    const nextTags = replaceTags ? replaceTransactionTags(snapshot.transactionTags, changedIds, resolved.tagIds) : snapshot.transactionTags;
    const ledgerEntries = snapshot.ledgerEntries.filter((entry) => !entry.transactionId || !financiallyAffectedTransactionIds.has(entry.transactionId));
    for (const transaction of nextTransactions) {
        if (!financiallyAffectedTransactionIds.has(transaction.id)) continue;
        const group = nextGroups.find((item) => item.id === transaction.groupId)!;
        ledgerEntries.push(...createLedgerEntriesForPaidTransaction(transaction, group));
    }
    return {
        snapshot: { ...snapshot, transactionGroups: recalculateGroupTotals(nextGroups, nextTransactions), transactions: nextTransactions, ledgerEntries, transactionTags: nextTags.filter((link) => nextIds.has(link.transactionId)) },
        affectedTransactionIds, financiallyAffectedTransactionIds, metadataOnly: !seriesScope && financiallyAffectedTransactionIds.size === 0,
    };
}
