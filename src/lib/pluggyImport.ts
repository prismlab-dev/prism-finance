import type { StatementImportRow } from "../context/finance/statementImport/types";
import type { TransactionDraft } from "../context/financeTypes";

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
}

/**
 * O id da Pluggy vira o id da transação no Prism, então o que já foi importado não volta.
 * Na conta, pendentes ficam de fora (o id pode mudar). No cartão, só compras: créditos são
 * pagamento de fatura ou estorno, e o pagamento o Prism já controla.
 */
export function buildPluggyDrafts(
    account: PluggyAccount,
    transactions: PluggyTransaction[],
    targetId: string,
    existingIds: ReadonlySet<string>,
): TransactionDraft[] {
    const isCard = account.type === "CREDIT";

    return transactions
        // No cartão a fatura aberta vem como pendente; a conferência por valor e data segura repetição se o id mudar.
        .filter((item) => (isCard || item.status !== "PENDING") && !existingIds.has(item.id) && item.amount !== 0)
        .filter((item) => !isCard || item.type === "DEBIT")
        .map((item) => {
            const isIncome = item.type === "CREDIT";
            const amount = Math.abs(item.amount);

            return {
                id: item.id,
                type: isIncome ? "income" : "spending",
                value: isIncome ? amount : -amount,
                date: item.date.slice(0, 10),
                description: item.description,
                // Compra no cartão só é paga junto com a fatura.
                status: isCard ? "pending" : "paid",
                transactionMode: "single",
                ...(isCard
                    ? { paymentMethod: "credit_card", creditCardId: targetId }
                    : { paymentMethod: "wallet", inWallet: targetId }),
            };
        });
}

/** Linhas para a conferência de extrato do app: só lançadas, entrada positiva. */
export function toPluggyStatementRows(transactions: PluggyTransaction[]): StatementImportRow[] {
    return transactions
        .filter((item) => item.status !== "PENDING" && item.amount !== 0)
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
export function suggestPluggyTarget(account: PluggyAccount, targets: { id: string; name: string }[]): string {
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
