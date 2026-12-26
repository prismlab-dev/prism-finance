import type { CreditCard, CreditCardInvoice, Transaction, TransactionGroup } from "../context/FinanceContext";
import { buildCreditCardInvoiceId, parseCreditCardInvoiceId, resolveCreditCardInvoiceCycle } from "../context/finance/invoiceCycles";
import { occurrenceId } from "../context/finance/recurrence/projectOccurrences";
import type { TransactionDraft } from "../context/financeTypes";
import { addMonthsToLocalDate } from "./localDate";
import type { PluggyTransaction } from "./pluggyImport";
import { daysBetween, findExistingOnCard, isCyclePaid, nameWords, similarity } from "./pluggyReview";

export interface CardSource {
    items: PluggyTransaction[];
    /** Antes disso o banco só serve de histórico para reconhecer fixas. */
    from: string;
    card: CreditCard;
    invoices: CreditCardInvoice[];
    groups: TransactionGroup[];
    transactions: Transaction[];
}

export interface CardItem {
    id: string;
    kind: "single" | "installment" | "recurring" | "planned";
    title: string;
    date: string;
    amount: number;
    /** O que será criado. Em "planned", vazio: a prevista é confirmada. */
    drafts: TransactionDraft[];
    planned: Transaction | null;
    existing: { title: string; date: string } | null;
    installments?: { first: number; count: number };
}

interface Purchase {
    id: string;
    date: string;
    amount: number;
    title: string;
    purchaseDate: string | null;
    installment: { number: number; count: number } | null;
}

const MARKER = /[\s(-]*(?:parc(?:ela)?\.?\s*)?(?<![\d/])(\d{1,2})(?:\s*\/\s*|\s+de\s+)(\d{1,2})\)?\s*$/i;

const isInstallment = (number: number, count: number) => Number.isInteger(number) && Number.isInteger(count) && count >= 2 && number >= 1 && number <= count;

function readPurchase(item: PluggyTransaction): Purchase {
    const date = item.date.slice(0, 10);
    const found = MARKER.exec(item.description);
    // "10/12" numa compra de 10 de dezembro é a data.
    const isDate = found && Number(found[1]) === Number(date.slice(8)) && Number(found[2]) === Number(date.slice(5, 7));
    const marker = found && !isDate && isInstallment(Number(found[1]), Number(found[2])) ? found : null;
    const fromBank = isInstallment(item.installmentNumber ?? NaN, item.totalInstallments ?? NaN) ? { number: item.installmentNumber!, count: item.totalInstallments! } : null;
    return {
        id: item.id,
        date,
        amount: Math.abs(item.amount),
        title: (marker && item.description.slice(0, marker.index).trim()) || item.description,
        purchaseDate: item.purchaseDate?.slice(0, 10) ?? null,
        installment: fromBank ?? (marker ? { number: Number(marker[1]), count: Number(marker[2]) } : null),
    };
}

const merchantKey = (title: string) => nameWords(title).join(" ") || title.trim().toLowerCase();
const sameName = (a: string, b: string) => Math.max(similarity(a, b), similarity(b, a)) >= 0.5;
const closeTo = (a: number, b: number, tolerance: number) => Math.abs(Math.abs(a) - Math.abs(b)) <= tolerance + 0.001;
const shiftCycle = (cycleKey: string, months: number) => addMonthsToLocalDate(`${cycleKey}-01`, months).slice(0, 7);

/** Parcelas da mesma compra: loja, total e valor iguais (a divisão pode deixar centavos em uma delas), sem repetir número. */
function groupInstallments(purchases: Purchase[]): Purchase[][] {
    const series: Purchase[][] = [];
    for (const item of [...purchases].sort((a, b) => a.installment!.number - b.installment!.number || a.date.localeCompare(b.date))) {
        const { number, count } = item.installment!;
        const match = series.find((rows) => {
            const [first] = rows;
            return first.installment!.count === count
                && merchantKey(first.title) === merchantKey(item.title)
                && closeTo(first.amount, item.amount, count / 100)
                && rows.every((other) => other.installment!.number !== number)
                && (!first.purchaseDate || !item.purchaseDate || daysBetween(first.purchaseDate, item.purchaseDate) <= 3);
        });
        if (match) match.push(item);
        else series.push([item]);
    }
    return series;
}

/** Fatura da parcela mais antiga recebida; o banco pode datar todas com o dia da compra. */
function firstRowCycle(rows: Purchase[], card: CreditCard): string {
    const [first] = rows;
    const { cycleKey } = resolveCreditCardInvoiceCycle(first.date, card.closingDay, card.dueDay);
    const datedAsPurchase = first.purchaseDate === first.date || (rows.length > 1 && rows.every((row) => row.date === first.date));
    return datedAsPurchase ? shiftCycle(cycleKey, first.installment!.number - 1) : cycleKey;
}

function findExistingSeries(rows: Purchase[], cycleKey: string, { card, groups, transactions, invoices }: CardSource, used: Set<string>): TransactionGroup | null {
    const [first] = rows;
    const { number, count } = first.installment!;
    const cycleOf = (item: Transaction) => invoices.find((invoice) => invoice.id === item.invoiceId)?.cycleKey ?? parseCreditCardInvoiceId(item.invoiceId ?? "")?.cycleKey;
    const match = groups.find((group) => {
        if (group.transactionMode !== "installment" || group.installmentCount !== count || used.has(group.id)) return false;
        const parts = transactions.filter((item) => item.groupId === group.id && item.creditCardId === card.id && closeTo(item.value, first.amount, count / 100));
        const aligned = parts.some((item) => cycleOf(item) === shiftCycle(cycleKey, (item.installmentNumber ?? 1) - number));
        return parts.length > 0 && (aligned || sameName(first.title, group.title));
    });
    if (match) used.add(match.id);
    return match ?? null;
}

/** Prevista do cartão que a cobrança confirma, sem lançar outra. */
function findForecast(purchase: Purchase, transactions: Transaction[], cardId: string, used: Set<string>): Transaction | null {
    const [best] = transactions
        .filter((item) => item.creditCardId === cardId && item.commitment === "forecast" && item.status === "pending" && !used.has(item.id))
        .filter((item) => {
            const days = daysBetween(purchase.date, item.date);
            return (days <= 5 && closeTo(item.value, purchase.amount, 0)) || (days <= 15 && closeTo(item.value, purchase.amount, purchase.amount * 0.1) && sameName(purchase.title, item.description));
        })
        .sort((a, b) => daysBetween(purchase.date, a.date) - daysBetween(purchase.date, b.date));
    if (best) used.add(best.id);
    return best ?? null;
}

/** Mesma loja cobrando uma vez por mês, com valor quase igual. */
function isMonthly(charges: { date: string; amount: number }[]): boolean {
    const sorted = [...charges].sort((a, b) => a.date.localeCompare(b.date));
    const gaps = sorted.slice(1).map((charge, index) => daysBetween(sorted[index].date, charge.date));
    const latest = sorted[sorted.length - 1];
    return gaps.length > 0 && gaps.every((days) => days >= 26 && days <= 35) && sorted.every((charge) => closeTo(charge.amount, latest.amount, latest.amount * 0.05));
}

/**
 * Compras do cartão como o Prism as grava: avulsas, parceladas e fixas mensais, já comparadas com o que existe.
 * `asSingle` traz as fixas que a pessoa disse serem gastos avulsos.
 */
export function buildCardItems(source: CardSource, asSingle: ReadonlySet<string> = new Set()): { items: CardItem[]; paid: number } {
    const { card, invoices, groups, transactions } = source;
    // O id da Pluggy fica na transação ou, nas fixas, no grupo.
    const known = new Set([...transactions.map((item) => item.id), ...groups.map((group) => group.id.replace(/^group-/, ""))]);
    const purchases = source.items.filter((item) => item.type === "DEBIT" && item.amount !== 0).map(readPurchase);
    const fresh = purchases.filter((item) => item.date >= source.from && !known.has(item.id));
    const isPaid = (cycleKey: string) => isCyclePaid(cycleKey, card.id, invoices);
    const items: CardItem[] = [];
    let paid = 0;

    const usedGroups = new Set<string>();
    for (const rows of groupInstallments(fresh.filter((item) => item.installment))) {
        const [first] = rows;
        const { number, count } = first.installment!;
        const cycleKey = firstRowCycle(rows, card);
        const numbers = Array.from({ length: count }, (_, index) => index + 1);
        const start = numbers.find((item) => item >= number && !isPaid(shiftCycle(cycleKey, item - number)));
        if (!start) {
            paid += rows.length;
            continue;
        }
        const rowOf = (item: number) => rows.find((row) => row.installment!.number === item);
        const amounts = numbers.map((item) => rowOf(item)?.amount ?? rows[rows.length - 1].amount);
        const existing = findExistingSeries(rows, cycleKey, source, usedGroups);
        const id = rowOf(start)?.id ?? first.id;
        const date = first.purchaseDate ?? first.date;
        items.push({
            id,
            kind: "installment",
            title: first.title,
            date,
            amount: -amounts[start - 1],
            planned: null,
            existing: existing ? { title: existing.title, date: transactions.find((item) => item.groupId === existing.id)?.date ?? date } : null,
            installments: { first: start, count },
            drafts: [
                {
                    id,
                    type: "spending",
                    value: -amounts.reduce((sum, amount) => sum + amount, 0),
                    date,
                    description: first.title,
                    status: "pending",
                    transactionMode: "installment",
                    installmentCount: count,
                    installmentAmounts: amounts,
                    firstInstallment: start,
                    installmentIds: numbers.map((item) => rowOf(item)?.id ?? null),
                    paymentMethod: "credit_card",
                    creditCardId: card.id,
                    invoiceId: buildCreditCardInvoiceId(card.id, shiftCycle(cycleKey, start - number)),
                },
            ],
        });
    }

    const singleDraft = (item: Purchase): TransactionDraft => ({
        id: item.id,
        type: "spending",
        value: -item.amount,
        date: item.date,
        description: item.title,
        // Compra no cartão só é paga junto com a fatura.
        status: "pending",
        transactionMode: "single",
        paymentMethod: "credit_card",
        creditCardId: card.id,
    });

    const single = fresh.filter((item) => !item.installment);
    const open = single.filter((item) => !isPaid(resolveCreditCardInvoiceCycle(item.date, card.closingDay, card.dueDay).cycleKey));
    paid += single.length - open.length;

    const usedForecasts = new Set<string>();
    const planned = new Map(open.map((item) => [item.id, findForecast(item, transactions, card.id, usedForecasts)]));
    const unplanned = open.filter((item) => !planned.get(item.id));
    const same = findExistingOnCard(
        unplanned.map((item, index) => ({ index, date: item.date, amount: -item.amount, description: item.title })),
        transactions.filter((item) => item.commitment !== "forecast"),
        card.id,
    );
    const existing = new Map([...same].map(([index, item]) => [unplanned[index].id, { title: item.description, date: item.date }]));
    const bankIds = new Set(purchases.map((item) => item.id));
    const history = transactions.filter((item) => item.creditCardId === card.id && item.type === "spending" && !item.installmentNumber && !item.occurrenceNumber && !bankIds.has(item.id));
    const inSeries = new Set<string>();

    for (const item of [...open].sort((a, b) => b.date.localeCompare(a.date))) {
        if (inSeries.has(item.id)) continue;
        const base = { id: item.id, title: item.title, date: item.date, amount: -item.amount, planned: planned.get(item.id) ?? null, existing: existing.get(item.id) ?? null };
        if (base.planned) {
            items.push({ ...base, kind: "planned", drafts: [] });
            continue;
        }

        const siblings = purchases.filter((other) => !other.installment && merchantKey(other.title) === merchantKey(item.title));
        const manual = history.filter(
            (other) => sameName(item.title, other.description) && !siblings.some((row) => daysBetween(row.date, other.date) <= 3 && closeTo(row.amount, other.value, 0)),
        );
        const charges = [...siblings, ...manual.map((other) => ({ date: other.date, amount: Math.abs(other.value) }))].filter((charge) => daysBetween(charge.date, item.date) <= 100);
        if (base.existing || asSingle.has(item.id) || !isMonthly(charges)) {
            items.push({ ...base, kind: "single", drafts: [singleDraft(item)] });
            continue;
        }

        // A mais recente inicia a série; cobranças anteriores ainda em fatura aberta entram avulsas, na mesma linha.
        const earlier = siblings.filter((other) => other.id !== item.id && open.includes(other) && !planned.get(other.id) && !existing.has(other.id));
        earlier.forEach((other) => inSeries.add(other.id));
        const groupId = `group-${item.id}`;
        items.push({
            ...base,
            kind: "recurring",
            drafts: [
                ...earlier.map(singleDraft),
                { ...singleDraft(item), id: occurrenceId(groupId, 1), groupId, transactionMode: "recurring", recurrenceRule: { frequency: "monthly", interval: 1, end: { type: "never" } } },
            ],
        });
    }

    return { items, paid };
}
