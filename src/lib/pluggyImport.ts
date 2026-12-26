import type { StatementImportRow } from "../context/finance/statementImport/types";

export interface PluggyAccount {
    id: string;
    type: "BANK" | "CREDIT";
    name: string;
    number: string;
    balance: number;
    /** Nome da instituição na Pluggy. */
    bank?: string;
}

export interface PluggyTransaction {
    id: string;
    date: string;
    description: string;
    amount: number;
    type: "DEBIT" | "CREDIT";
    status?: "PENDING" | "POSTED";
    /** Só em compra parcelada, e só quando o banco informa. */
    installmentNumber?: number | null;
    totalInstallments?: number | null;
    purchaseDate?: string | null;
    /** Quem pagou e quem recebeu têm o mesmo documento. */
    sameOwner?: boolean;
}

export const isPostedPluggyItem = (item: PluggyTransaction) => item.status !== "PENDING" && item.amount !== 0;

/** Linhas para a conferência de extrato do app: só lançadas, entrada positiva. */
export function toPluggyStatementRows(transactions: PluggyTransaction[]): StatementImportRow[] {
    return transactions
        .filter(isPostedPluggyItem)
        .map((item) => ({
            date: item.date.slice(0, 10),
            amount: item.type === "CREDIT" ? Math.abs(item.amount) : -Math.abs(item.amount),
            description: item.description,
        }));
}

const GENERIC_WORDS = new Set(["conta", "corrente", "poupanca", "cartao", "credito", "debito", "banco", "carteira", "bank", "card"]);

function words(value: string): string[] {
    return value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        // "C6Bank", "C6 BANK" e "Banco C6" são o mesmo banco.
        .map((word) => word.replace(/^(banco|bank)(?=.)|(?<=.)(banco|bank)$/g, ""))
        .filter((word) => word.length > 1 && !GENERIC_WORDS.has(word));
}

/** "MeuPluggy" é o conector intermediário, não o banco: aí vale o nome da conta. */
export function pluggyBankName({ bank, name }: PluggyAccount): string {
    return bank && !/pluggy/i.test(bank) ? bank : name;
}

/** Carteira ou cartão com o nome do banco. Empate ou nada em comum devolve "": melhor perguntar que errar. */
export function suggestPluggyTarget(account: Pick<PluggyAccount, "name" | "bank">, targets: { id: string; name: string }[]): string {
    const wanted = new Set(words(`${account.bank ?? ""} ${account.name}`));
    const scored = targets
        .map((target) => ({ id: target.id, score: words(target.name).filter((word) => wanted.has(word)).length }))
        .filter((target) => target.score > 0)
        .sort((a, b) => b.score - a.score);
    return scored[0] && scored[0].score !== scored[1]?.score ? scored[0].id : "";
}

const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** IDs de conexão dentro de qualquer texto colado, sem repetir e sem o Client ID. */
export function extractPluggyItemIds(text: string, clientId = ""): string[] {
    const found = (text.match(UUIDS) ?? []).map((id) => id.toLowerCase());
    return [...new Set(found)].filter((id) => id !== clientId.trim().toLowerCase());
}
