import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { Transaction, TransactionStatus } from "../../../context/FinanceContext";
import type { TransactionGroup } from "../../../context/finance/domainTypes";
import { parseAppDate } from "../../../lib/localDate";
import { formatCurrencyBRL, formatTransactionDate } from "../../transactions/transactionView";

/** Só os campos ativados e preenchidos; o resto fica como está. */
export interface BulkPatch {
    categoryId?: string;
    beneficiaryId?: string;
    status?: TransactionStatus;
    tagIdsToAdd?: string[];
}

export const STATUS_LABEL: Record<TransactionStatus, string> = { pending: "Pendente", paid: "Paga", skipped: "Ignorada", cancelled: "Cancelada" };

/** Pagamento de fatura não entra na edição nem na exclusão em massa. */
export const isInvoicePayment = (transaction: Transaction) => Boolean(transaction.paymentForInvoiceId);

export function countChanged(transactions: Transaction[], patch: BulkPatch): number {
    const { categoryId, beneficiaryId, status, tagIdsToAdd } = patch;
    return transactions.filter(
        (transaction) =>
            !isInvoicePayment(transaction) &&
            ((categoryId !== undefined && transaction.categoryId !== categoryId) ||
                (beneficiaryId !== undefined && transaction.beneficiaryId !== beneficiaryId) ||
                (status !== undefined && transaction.status !== status) ||
                (tagIdsToAdd?.some((tagId) => !transaction.tagIds.includes(tagId)) ?? false)),
    ).length;
}

const TYPE_LABEL: Record<Transaction["type"], string> = { income: "Receitas", spending: "Despesas", transfer: "Transferências" };

/** Total por tipo, para não somar receita com despesa. */
export function describeTotals(transactions: Transaction[]): string[] {
    const totals = new Map<Transaction["type"], number>();
    transactions.forEach((transaction) => totals.set(transaction.type, (totals.get(transaction.type) ?? 0) + transaction.value));
    return Array.from(totals, ([type, total]) => `${TYPE_LABEL[type]} R$ ${formatCurrencyBRL(total)}`);
}

export function describeDateRange(transactions: Transaction[]): string {
    const dates = transactions.map((transaction) => transaction.date).sort();
    const first = formatTransactionDate(dates[0] ?? "");
    const last = formatTransactionDate(dates[dates.length - 1] ?? "");
    return first === last ? first : `${first} a ${last}`;
}

/** "2027-01" → "jan/27". */
export function formatCycleLabel(cycleKey: string): string {
    const date = parseAppDate(`${cycleKey}-01`);
    return date ? format(date, "MMM/yy", { locale: ptBR }) : cycleKey;
}

export function formatRowAmount(transaction: Transaction): string {
    return `${transaction.type === "spending" ? "− " : ""}${formatCurrencyBRL(transaction.value)}`;
}

export function rowTitle(transaction: Transaction, groups: TransactionGroup[]): string {
    const title = transaction.description || transaction.category.label;
    const count = transaction.installmentNumber ? groups.find((group) => group.id === transaction.groupId)?.installmentCount : null;
    return count ? `${title} · ${transaction.installmentNumber}/${count}` : title;
}

/** Linhas selecionadas cuja série (parcelas ou recorrência) tem outras linhas fora da seleção. */
export function findPartialSeries(selected: Transaction[], all: Transaction[], groups: TransactionGroup[]): Transaction[] {
    const series = new Map(groups.map((group) => [group.id, group.recurrenceRule?.seriesId ?? group.id]));
    const seriesOf = (transaction: Transaction) => series.get(transaction.groupId) ?? transaction.groupId;
    const selectedIds = new Set(selected.map((transaction) => transaction.id));
    const outside = new Set(all.filter((transaction) => !selectedIds.has(transaction.id)).map(seriesOf));
    return selected.filter((transaction) => outside.has(seriesOf(transaction)));
}

export function pluralTransactions(count: number): string {
    return `${count} ${count === 1 ? "transação" : "transações"}`;
}
