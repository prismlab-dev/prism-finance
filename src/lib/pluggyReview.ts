import type { Category, CreditCard, CreditCardInvoice, Transaction } from "../context/FinanceContext";
import { resolveCreditCardInvoiceCycle } from "../context/finance/invoiceCycles";

export interface BankRow {
    date: string;
    amount: number;
    description: string;
}

// Trechos que o banco repete em qualquer lançamento e não identificam quem recebeu.
const NOISE = /\b(compra|no|de|da|do|debito|credito|cartao|pix|enviado|recebido|transferencia|pagamento|automatico|boleto|para|ltda|sa|me)\b/g;

function words(value: string): string[] {
    return value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replace(/[^a-z]+/g, " ")
        .replace(NOISE, " ")
        .split(" ")
        .filter((word) => word.length > 2);
}

/** Fração das palavras do texto do banco que aparecem no outro texto. */
function similarity(bankText: string, other: string): number {
    const wanted = words(bankText);
    const found = new Set(words(other));
    return wanted.length ? wanted.filter((word) => found.has(word)).length / wanted.length : 0;
}

const isSameDirection = (amount: number, transaction: Transaction) => transaction.type !== "transfer" && (transaction.type === "income") === amount > 0;

const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** Categoria do lançamento parecido mais recente ou, sem histórico, a que tem o nome no texto. */
export function suggestCategoryId(row: BankRow, transactions: Transaction[], categories: Category[]): string {
    const type = row.amount > 0 ? "income" : "expense";
    const usable = categories.filter((category) => category.isActive && category.type === type);
    const usableIds = new Set(usable.map((category) => category.id));
    const [best] = transactions
        .filter((item) => item.categoryId && usableIds.has(item.categoryId) && isSameDirection(row.amount, item))
        .map((item) => ({ item, score: similarity(row.description, item.description) }))
        .filter((entry) => entry.score >= 0.5)
        .sort((a, b) => b.score - a.score || b.item.date.localeCompare(a.item.date));
    if (best) return best.item.categoryId!;

    return usable.find((category) => words(category.name).length > 0 && similarity(category.name, row.description) === 1)?.id ?? "";
}

/**
 * Lançamentos pendentes da carteira que a linha do banco quita: até 5 dias e 10% de diferença,
 * com nome parecido ou valor idêntico. Um pendente só atende uma linha.
 */
export function findPlanned(rows: (BankRow & { index: number })[], transactions: Transaction[], walletId: string): Map<number, Transaction> {
    const pending = transactions.filter((item) => item.status === "pending" && item.inWallet === walletId && !item.creditCardId);
    const used = new Set<string>();
    const matches = new Map<number, Transaction>();

    for (const row of rows) {
        const [best] = pending
            .filter((item) => !used.has(item.id) && isSameDirection(row.amount, item) && daysBetween(row.date, item.date) <= 5)
            .map((item) => ({ item, gap: Math.abs(Math.abs(item.value) - Math.abs(row.amount)), named: similarity(row.description, item.description) > 0 }))
            .filter((entry) => entry.gap < 0.005 || (entry.named && entry.gap <= Math.abs(row.amount) * 0.1))
            .sort((a, b) => a.gap - b.gap || daysBetween(row.date, a.item.date) - daysBetween(row.date, b.item.date));
        if (best) {
            used.add(best.item.id);
            matches.set(row.index, best.item);
        }
    }

    return matches;
}

/**
 * Lançamentos da carteira que já representam a linha do banco, em qualquer status (inclusive ignorados,
 * que o servidor não compara): mesmo valor e sentido, a até 3 dias. Cada um atende uma linha só.
 */
export function findExisting(rows: (BankRow & { index: number })[], transactions: Transaction[], walletId: string): Map<number, Transaction> {
    const used = new Set<string>();
    const matches = new Map<number, Transaction>();
    const movesLike = (item: Transaction, amount: number) => {
        if (item.creditCardId || item.status === "pending") return false;
        if (item.type === "transfer") return (amount < 0 ? item.inWallet : item.destinationWalletId) === walletId;
        return item.inWallet === walletId && isSameDirection(amount, item);
    };

    for (const row of rows) {
        const [best] = transactions
            .filter((item) => !used.has(item.id) && movesLike(item, row.amount))
            .filter((item) => Math.abs(Math.abs(item.value) - Math.abs(row.amount)) < 0.005 && daysBetween(row.date, item.date) <= 3)
            .sort((a, b) => daysBetween(row.date, a.date) - daysBetween(row.date, b.date) || similarity(row.description, b.description) - similarity(row.description, a.description));
        if (best) {
            used.add(best.id);
            matches.set(row.index, best);
        }
    }

    return matches;
}

/** Pix ou transferência com o nome de alguém da equipe: primeiro nome e, se houver, mais um sobrenome. */
export function findTeamMember<T extends { uid: string; displayName: string }>(description: string, members: T[]): T | null {
    if (!/\b(pix|transfer\w*|ted)\b/i.test(description)) return null;
    const found = new Set(words(description));
    const matching = members.filter((member) => {
        const [first, ...rest] = words(member.displayName);
        return Boolean(first) && found.has(first) && (rest.length === 0 || rest.some((word) => found.has(word)));
    });
    return matching.length === 1 ? matching[0] : null;
}

/**
 * No cartão: compra já lançada com o mesmo valor, a até 3 dias, ou com nome parecido no mesmo ciclo
 * (parcelas costumam ter a data da fatura, não a da compra).
 */
export function findExistingOnCard(rows: (BankRow & { index: number })[], transactions: Transaction[], cardId: string): Map<number, Transaction> {
    const used = new Set<string>();
    const matches = new Map<number, Transaction>();

    for (const row of rows) {
        const [best] = transactions
            .filter((item) => !used.has(item.id) && item.creditCardId === cardId && item.type !== "transfer")
            .filter((item) => Math.abs(Math.abs(item.value) - Math.abs(row.amount)) < 0.005)
            .filter((item) => daysBetween(row.date, item.date) <= 3 || (daysBetween(row.date, item.date) <= 35 && similarity(row.description, item.description) >= 0.5))
            .sort((a, b) => daysBetween(row.date, a.date) - daysBetween(row.date, b.date));
        if (best) {
            used.add(best.id);
            matches.set(row.index, best);
        }
    }

    return matches;
}

/** Fatura com pagamento é só consulta: compra que cairia nela não pode entrar. */
export function isInPaidInvoice(date: string, card: CreditCard, invoices: CreditCardInvoice[]): boolean {
    const { cycleKey } = resolveCreditCardInvoiceCycle(date, card.closingDay, card.dueDay);
    return invoices.some((invoice) => invoice.creditCardId === card.id && invoice.cycleKey === cycleKey && invoice.paidAmount > 0);
}
