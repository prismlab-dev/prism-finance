import type { FinanceSnapshot, TransactionSeriesScope } from "../domainTypes";
import { materializeOccurrence } from "../recurrence/materializeOccurrence";
import { isConsolidatedOccurrence, recurringOrdinal } from "../recurrence/updateRecurringSeries";
import { getLocalTodayDate } from "../../../lib/localDate";
import { recalculateGroupTotals } from "./helpers";
import { parseInvoicePaymentNote } from "../financeCore";
import { syncCreditCardInvoices } from "../syncCreditCardInvoices";
import { assertInvoiceMutation } from "../invoiceMutations";
import { occurrenceDate } from "../recurrence/projectOccurrences";

export function deleteTransactionsSnapshot(before: FinanceSnapshot, transactionId: string, scope: TransactionSeriesScope, today = getLocalTodayDate()): FinanceSnapshot {
    const snapshot = materializeOccurrence(before, transactionId);
    const selected = snapshot.transactions.find((item) => item.id === transactionId)!;
    const group = snapshot.transactionGroups.find((item) => item.id === selected.groupId)!;
    const seriesId = group.recurrenceRule?.seriesId ?? group.id;
    const recurring = group.transactionMode === "recurring";
    const selectedNumber = recurring ? recurringOrdinal(selected, group) : selected.installmentNumber ?? 1;
    const groupsById = new Map(snapshot.transactionGroups.map((item) => [item.id, item]));
    const removed = new Set<string>();
    const transactions = snapshot.transactions.flatMap((transaction) => {
        const parent = groupsById.get(transaction.groupId)!;
        const sameSeries = recurring ? (parent.recurrenceRule?.seriesId ?? parent.id) === seriesId : parent.id === group.id;
        const number = recurring && sameSeries ? recurringOrdinal(transaction, parent) : transaction.installmentNumber ?? 1;
        const targeted = sameSeries && (scope === "single" ? transaction.id === selected.id : scope === "all" || number >= selectedNumber);
        if (!targeted) return [transaction];
        // Installments are one purchase: it goes away entirely, or assertInvoiceMutation rejects it.
        if (recurring && scope !== "single" && isConsolidatedOccurrence(transaction, parent, today)) return [transaction];
        removed.add(transaction.id);
        return [];
    });
    const groupsWithTransactions = new Set(transactions.map((item) => item.groupId));
    const groups = snapshot.transactionGroups.flatMap((item) => {
        if (item.transactionMode !== "recurring") return groupsWithTransactions.has(item.id) ? [item] : [];
        if ((item.recurrenceRule?.seriesId ?? item.id) !== seriesId) return [item];
        if (scope === "single") {
            const rule = item.recurrenceRule!;
            const excludedDate = occurrenceDate(rule, selectedNumber);
            return [{ ...item, recurrenceRule: { ...rule, excludedDates: [...new Set([...rule.excludedDates, excludedDate])] } }];
        }
        return [{ ...item, recurrenceRule: { ...item.recurrenceRule!, seriesId, stopNumber: Math.min(item.recurrenceRule?.stopNumber ?? Infinity, scope === "all" ? 0 : selectedNumber - 1) } }];
    });
    const invoices = snapshot.creditCardInvoices.map((invoice) => {
        const paidAmount = transactions.reduce((sum, transaction) => {
            const paymentId = transaction.paymentForInvoiceId ?? parseInvoicePaymentNote(transaction.notes)?.invoiceId;
            return paymentId === invoice.id && transaction.status === "paid" ? sum + transaction.amount : sum;
        }, 0);
        return { ...invoice, paidAmount };
    });
    const synced = syncCreditCardInvoices({ creditCards: snapshot.creditCards, transactionGroups: groups, transactions, existingInvoices: invoices });
    const next = {
        ...snapshot, transactions: synced.transactions, transactionGroups: recalculateGroupTotals(groups, synced.transactions), creditCardInvoices: synced.creditCardInvoices,
        ledgerEntries: snapshot.ledgerEntries.filter((entry) => !entry.transactionId || !removed.has(entry.transactionId)),
        transactionTags: snapshot.transactionTags.filter((link) => transactions.some((item) => item.id === link.transactionId)),
    };
    // The synced paidAmount is capped by the charges just removed; payments that remain still protect the invoice.
    assertInvoiceMutation(before, { ...next, creditCardInvoices: invoices });
    return next;
}

/**
 * Exclusão em lote: só as linhas escolhidas (escopo "single"), com as mesmas proteções da exclusão de uma.
 * Tudo ou nada: se uma falhar, o erro sobe e nenhum snapshot sai daqui. Pagamentos de fatura ficam fora.
 */
export function deleteTransactionsBulkSnapshot(before: FinanceSnapshot, transactionIds: string[], today = getLocalTodayDate()): FinanceSnapshot {
    return [...new Set(transactionIds)].reduce((snapshot, id) => {
        const stored = snapshot.transactions.find((item) => item.id === id);
        if (stored && (stored.paymentForInvoiceId || parseInvoicePaymentNote(stored.notes))) return snapshot;
        return deleteTransactionsSnapshot(snapshot, id, "single", today);
    }, before);
}
