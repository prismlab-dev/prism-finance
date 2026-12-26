import { NO_WALLET_ID, type Transaction, type Wallet } from "../context/FinanceContext";
import { suggestPluggyTarget, type PluggyTransaction } from "./pluggyImport";
import { daysBetween, nameWords, type BankRow } from "./pluggyReview";

export interface OtherAccount {
    /** Vazio quando a pessoa ainda não ligou a conta a uma carteira. */
    walletId: string;
    items: PluggyTransaction[];
}

export interface OwnTransfer {
    /** A outra carteira, ou NO_WALLET_ID quando não dá para saber qual é. */
    walletId: string;
    /** A outra ponta, gravada antes como despesa, receita ou transferência para fora, que esta substitui. */
    replaces: Transaction | null;
}

interface FindOwnTransfersParams {
    rows: (BankRow & { index: number; sameOwner: boolean })[];
    walletId: string;
    transactions: Transaction[];
    others: OtherAccount[];
    wallets: Wallet[];
    ownName: string;
}

const isTransferText = (text: string) => /\b(pix|ted|doc|transf\w*)\b/i.test(text.normalize("NFD").replace(/\p{Diacritic}/gu, ""));

/** Nome e ao menos um sobrenome: só o primeiro nome serviria para qualquer xará. */
function mentions(text: string, ownName: string): boolean {
    const [first, ...rest] = nameWords(ownName);
    const found = new Set(nameWords(text));
    return Boolean(first) && found.has(first) && rest.some((word) => found.has(word));
}

/** Carteira e valor com sinal do que já está gravado; nulo se a transferência já tem as duas pontas. */
function savedSide(item: Transaction): { walletId: string; amount: number } | null {
    const value = Math.abs(item.value);
    if (item.type !== "transfer") return { walletId: item.inWallet, amount: item.type === "income" ? value : -value };
    if (!item.destinationWalletId) return { walletId: item.inWallet, amount: -value };
    return item.inWallet ? null : { walletId: item.destinationWalletId, amount: value };
}

/**
 * Dinheiro que só trocou de carteira: saiu de uma e entrou em outra com o mesmo valor, em até um dia.
 * Sem a outra ponta, vale o Pix no próprio nome, como transferência de ou para fora do app.
 */
export function findOwnTransfers({ rows, walletId, transactions, others, wallets, ownName }: FindOwnTransfersParams): Map<number, OwnTransfer> {
    const found = new Map<number, OwnTransfer>();
    const used = new Set<string>();
    const otherWallets = wallets.filter((wallet) => wallet.isActive && wallet.id !== walletId);
    const isOtherWallet = (id: string) => otherWallets.some((wallet) => wallet.id === id);

    for (const row of rows) {
        const isOwn = row.sameOwner || mentions(row.description, ownName);
        const isPair = (id: string, amount: number, date: string, text: string) =>
            !used.has(id) &&
            Math.abs(amount + row.amount) < 0.005 &&
            daysBetween(row.date, date) <= 1 &&
            (isOwn || mentions(text, ownName) || (isTransferText(row.description) && isTransferText(text)));
        const closest = <T extends { date: string }>(items: T[]) => [...items].sort((a, b) => daysBetween(row.date, a.date) - daysBetween(row.date, b.date))[0];

        const saved = closest(
            transactions.flatMap((item) => {
                const side = savedSide(item);
                const isPlain = item.status === "paid" && !item.creditCardId && !item.systemKind && !item.isTeamIncome && !item.installmentNumber && !item.occurrenceNumber;
                if (!side || !isPlain || !isOtherWallet(side.walletId)) return [];
                const text = item.type === "transfer" ? `transferencia ${item.description}` : item.description;
                return isPair(item.id, side.amount, item.date, text) ? [{ date: item.date, item, walletId: side.walletId }] : [];
            }),
        );
        if (saved) {
            used.add(saved.item.id);
            found.set(row.index, { walletId: saved.walletId, replaces: saved.item });
            continue;
        }

        const inBank = closest(
            others.flatMap((other) =>
                other.items
                    .filter((item) => item.status !== "PENDING")
                    .map((item) => ({ ...item, date: item.date.slice(0, 10), walletId: other.walletId }))
                    .filter((item) => isPair(item.id, item.type === "CREDIT" ? Math.abs(item.amount) : -Math.abs(item.amount), item.date, item.description)),
            ),
        );
        if (inBank) used.add(inBank.id);
        if (inBank || (isOwn && isTransferText(row.description))) {
            const named = suggestPluggyTarget({ name: row.description, bank: "" }, otherWallets);
            found.set(row.index, { walletId: inBank && isOtherWallet(inBank.walletId) ? inBank.walletId : named || NO_WALLET_ID, replaces: null });
        }
    }

    return found;
}
