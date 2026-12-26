import { countedValue } from "../../../context/finance/teamExpense";
import type { Category, CreditCardInvoice, PlanningBudget, Transaction, TransactionGroup } from "../../../context/FinanceContext";
import { getMonthKeyFromDateValue, parseCreditCardInvoiceId } from "../../../context/financeTypes";
import { shiftMonth } from "../statement/statementPageShared";
import { buildBudgetRuleContext, matchesBudgetRules, type BudgetRuleContext, type BudgetRuleSet } from "./budgetRules";
import { roundToCents } from "../../../lib/primitives";

export const BUDGET_HISTORY_MONTHS = 6;
export const BUDGET_MONTH_PARAM = "month";

/** `?month=yyyy-MM` da lista e do detalhe; inválido → null (mês atual). */
export function readBudgetMonthParam(value: string | null): string | null {
    return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}
const SUGGESTION_MONTHS = 3;

/** exceeded: realizado passou do teto · at_risk: o previsto do mês vai passar · warning: realizado atingiu o alerta. */
export type BudgetStatus = "ok" | "warning" | "at_risk" | "exceeded";

export interface BudgetHistoryPoint {
    monthKey: string;
    /** Realizado + previsto. */
    amount: number;
    /** Só o realizado; é ele que decide se o mês passou do teto. */
    spent: number;
}

/** exceeded: o realizado passou do teto · at_risk: só o previsto leva o mês acima. */
export function getBudgetHistoryPointStatus(point: BudgetHistoryPoint, cap: number): "ok" | "at_risk" | "exceeded" {
    if (point.spent > cap) return "exceeded";
    return point.amount > cap ? "at_risk" : "ok";
}

export interface BudgetTransactionEntry {
    transaction: Transaction;
    isForecast: boolean;
    /** Outros orçamentos em que a mesma despesa também entra. */
    alsoInBudgetIds: string[];
}

export interface BudgetProgress {
    budget: PlanningBudget;
    /** Lançado até hoje. */
    spent: number;
    /** Agendado para depois de hoje ou ocorrência projetada de série. */
    forecast: number;
    projected: number;
    remaining: number;
    usedPercent: number;
    status: BudgetStatus;
    /** Quanto ainda dá para gastar por dia até o fim do mês (só no mês corrente). */
    dailyAllowance: number | null;
    history: BudgetHistoryPoint[];
    /** Transações do mês que compõem `spent` (lançadas) e `forecast` (previstas), mais recentes primeiro. */
    entries: BudgetTransactionEntry[];
    /** Quantas dessas transações também entram em outro orçamento. */
    sharedCount: number;
}

export interface BudgetsOverview {
    progresses: BudgetProgress[];
    budgeted: number;
    /** Totais por despesa distinta: uma despesa em dois orçamentos conta uma vez. */
    spent: number;
    projected: number;
    unbudgetedSpent: number;
    /** Despesas fora dos orçamentos, lançadas + previstas. */
    unbudgetedProjected: number;
    /** Visão de caixa do mês: despesas fora do cartão pagas + o já pago das faturas que vencem no mês. */
    cashSpent: number;
    /** Despesas fora do cartão ainda não pagas + o que falta pagar das faturas que vencem no mês (lançado e previsto). */
    cashForecast: number;
    /** O que ainda cabe nos tetos: soma do restante de cada orçamento, sem contar os estourados. */
    remainingInCaps: number;
    /** Receitas do mês (recebidas e previstas). */
    income: number;
    exceededCount: number;
    attentionCount: number;
    /** Cada despesa distinta do mês; `alsoInBudgetIds` traz todos os orçamentos em que ela entra. */
    monthEntries: BudgetTransactionEntry[];
}

export interface BudgetComputationInput {
    budgets: PlanningBudget[];
    categories: Category[];
    /** Resolve regras de série recorrente pela série, não pelo grupo de revisão. */
    groups: TransactionGroup[];
    transactions: Transaction[];
    creditCardInvoices: CreditCardInvoice[];
    monthKey: string;
    /** yyyy-MM-dd */
    today: string;
}

const STATUS_SEVERITY: Record<BudgetStatus, number> = { exceeded: 3, at_risk: 2, warning: 1, ok: 0 };

function sumValues(transactions: Transaction[]): number {
    return roundToCents(transactions.reduce((sum, transaction) => sum + countedValue(transaction), 0));
}

export function isBudgetSpending(transaction: Transaction): boolean {
    return (
        transaction.type === "spending" &&
        transaction.systemKind !== "invoice_payment" &&
        !transaction.isNonCashSettlement &&
        transaction.status !== "cancelled" &&
        transaction.status !== "skipped"
    );
}

type InvoicesById = Map<string, CreditCardInvoice>;

function indexInvoices(invoices: CreditCardInvoice[]): InvoicesById {
    return new Map(invoices.map((invoice) => [invoice.id, invoice]));
}

/** O orçamento conta a despesa quando ela é paga: compra no cartão entra no mês em que a fatura dela vence. */
function getBudgetMonthKey(transaction: Transaction, invoices: InvoicesById): string {
    const purchaseMonth = getMonthKeyFromDateValue(transaction.date);
    if (!transaction.creditCardId) return purchaseMonth;
    const invoice = invoices.get(transaction.invoiceId ?? "");
    if (invoice) return getMonthKeyFromDateValue(invoice.dueDate);
    return parseCreditCardInvoiceId(transaction.invoiceId ?? "")?.cycleKey ?? shiftMonth(purchaseMonth, Math.max(1, transaction.installmentNumber ?? 1) - 1);
}

function isInMonth(transaction: Transaction, monthKey: string, invoices: InvoicesById): boolean {
    return getBudgetMonthKey(transaction, invoices) === monthKey;
}

/** Gasto = pago: na carteira, a própria despesa; no cartão, a fatura dela. O resto é previsto, independente da data. */
function isForecast(transaction: Transaction, invoices: InvoicesById): boolean {
    if (transaction.isProjected) return true;
    return transaction.creditCardId ? invoices.get(transaction.invoiceId ?? "")?.status !== "paid" : transaction.status !== "paid";
}

function getDaysLeftInMonth(monthKey: string, today: string): number | null {
    if (!today.startsWith(monthKey)) {
        return null;
    }

    const [year, month] = monthKey.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return lastDay - Number(today.slice(8, 10)) + 1;
}

export function resolveStatus(spent: number, projected: number, budget: Pick<PlanningBudget, "amount" | "alertPercent">): BudgetStatus {
    if (spent > budget.amount) return "exceeded";
    if (projected > budget.amount) return "at_risk";
    const spentCents = Math.round(spent * 100);
    const capCents = Math.round(budget.amount * 100);
    if (spentCents * 100 >= capCents * budget.alertPercent) return "warning";
    return "ok";
}

function findMatchingBudgetIds(transaction: Transaction, budgets: PlanningBudget[], context: BudgetRuleContext): string[] {
    return budgets.filter((budget) => matchesBudgetRules(transaction, budget, context)).map((budget) => budget.id);
}

function toMonthEntries(matched: Transaction[], monthKey: string, invoices: InvoicesById, alsoIn: (transaction: Transaction) => string[]): BudgetTransactionEntry[] {
    return matched
        .filter((transaction) => isInMonth(transaction, monthKey, invoices))
        .map((transaction) => ({ transaction, isForecast: isForecast(transaction, invoices), alsoInBudgetIds: alsoIn(transaction) }))
        .sort((a, b) => b.transaction.date.localeCompare(a.transaction.date) || b.transaction.value - a.transaction.value);
}

function sumEntries(entries: BudgetTransactionEntry[]) {
    const projected = sumValues(entries.map((entry) => entry.transaction));
    const forecast = sumValues(entries.filter((entry) => entry.isForecast).map((entry) => entry.transaction));
    return { projected, forecast, spent: roundToCents(projected - forecast) };
}

/** Compras no cartão chegam pelo valor da fatura que vence no mês; as demais despesas, pela própria transação. */
function summarizeMonthCash(monthSpending: Transaction[], invoices: CreditCardInvoice[], monthKey: string) {
    const outsideCard = monthSpending.filter((transaction) => !transaction.creditCardId);
    const dueInvoices = invoices.filter((invoice) => getMonthKeyFromDateValue(invoice.dueDate) === monthKey);
    const invoicePaid = dueInvoices.reduce((sum, invoice) => sum + invoice.paidAmount, 0);
    const invoiceOpen = dueInvoices.reduce((sum, invoice) => sum + Math.max(0, invoice.totalAmount + (invoice.forecastAmount ?? 0) - invoice.paidAmount), 0);

    return {
        cashSpent: roundToCents(sumValues(outsideCard.filter((transaction) => !isForecast(transaction, new Map()))) + invoicePaid),
        cashForecast: roundToCents(sumValues(outsideCard.filter((transaction) => isForecast(transaction, new Map()))) + invoiceOpen),
    };
}

export function buildBudgetsOverview({ budgets, categories, groups, transactions, creditCardInvoices, monthKey, today }: BudgetComputationInput): BudgetsOverview {
    const context = buildBudgetRuleContext(categories, groups);
    const invoices = indexInvoices(creditCardInvoices);
    const spending = transactions.filter(isBudgetSpending);
    const monthSpending = spending.filter((transaction) => isInMonth(transaction, monthKey, invoices));
    const budgetIdsByTransactionId = new Map(monthSpending.map((transaction) => [transaction.id, findMatchingBudgetIds(transaction, budgets, context)]));
    const daysLeft = getDaysLeftInMonth(monthKey, today);
    const historyMonthKeys = Array.from({ length: BUDGET_HISTORY_MONTHS }, (_, index) => shiftMonth(monthKey, index - BUDGET_HISTORY_MONTHS + 1));

    const progresses = budgets.map((budget): BudgetProgress => {
        const matched = spending.filter((transaction) => matchesBudgetRules(transaction, budget, context));
        const entries = toMonthEntries(matched, monthKey, invoices, (transaction) => (budgetIdsByTransactionId.get(transaction.id) ?? []).filter((id) => id !== budget.id));
        const { spent, forecast, projected } = sumEntries(entries);

        return {
            budget,
            spent,
            forecast,
            projected,
            remaining: roundToCents(budget.amount - projected),
            usedPercent: budget.amount > 0 ? (spent / budget.amount) * 100 : 0,
            status: resolveStatus(spent, projected, budget),
            dailyAllowance: daysLeft === null ? null : roundToCents(Math.max(0, budget.amount - projected) / daysLeft),
            history: historyMonthKeys.map((historyMonthKey) => {
                const monthMatched = matched.filter((transaction) => isInMonth(transaction, historyMonthKey, invoices));
                return { monthKey: historyMonthKey, amount: sumValues(monthMatched), spent: sumValues(monthMatched.filter((transaction) => !isForecast(transaction, invoices))) };
            }),
            entries,
            sharedCount: entries.filter((entry) => entry.alsoInBudgetIds.length > 0).length,
        };
    });

    progresses.sort((a, b) => STATUS_SEVERITY[b.status] - STATUS_SEVERITY[a.status] || b.projected / b.budget.amount - a.projected / a.budget.amount);

    const isBudgeted = (transaction: Transaction) => (budgetIdsByTransactionId.get(transaction.id) ?? []).length > 0;
    const isPosted = (transaction: Transaction) => !isForecast(transaction, invoices);

    return {
        monthEntries: toMonthEntries(monthSpending, monthKey, invoices, (transaction) => budgetIdsByTransactionId.get(transaction.id) ?? []),
        progresses,
        budgeted: roundToCents(budgets.reduce((sum, budget) => sum + budget.amount, 0)),
        spent: sumValues(monthSpending.filter((transaction) => isBudgeted(transaction) && isPosted(transaction))),
        projected: sumValues(monthSpending.filter(isBudgeted)),
        unbudgetedSpent: sumValues(monthSpending.filter((transaction) => !isBudgeted(transaction) && isPosted(transaction))),
        unbudgetedProjected: sumValues(monthSpending.filter((transaction) => !isBudgeted(transaction))),
        ...summarizeMonthCash(monthSpending, creditCardInvoices, monthKey),
        remainingInCaps: roundToCents(progresses.reduce((sum, progress) => sum + Math.max(0, progress.remaining), 0)),
        // Acerto de equipe entra no caixa, mas não é receita.
        income: sumValues(transactions.filter((transaction) => transaction.type === "income" && transaction.systemKind !== "team_settlement" && transaction.status !== "cancelled" && transaction.status !== "skipped" && isInMonth(transaction, monthKey, invoices))),
        exceededCount: progresses.filter((progress) => progress.status === "exceeded").length,
        attentionCount: progresses.filter((progress) => progress.status === "warning" || progress.status === "at_risk").length,
    };
}

/** Troca (ou acrescenta) só o orçamento com esse id, preservando os demais da lista atual. */
export function upsertBudgetById(budgets: PlanningBudget[], budget: PlanningBudget): PlanningBudget[] {
    return budgets.some((item) => item.id === budget.id) ? budgets.map((item) => (item.id === budget.id ? budget : item)) : [...budgets, budget];
}

export function removeBudgetById(budgets: PlanningBudget[], budgetId: string): PlanningBudget[] {
    return budgets.filter((item) => item.id !== budgetId);
}

export interface BudgetRulesPreview {
    entries: BudgetTransactionEntry[];
    spent: number;
    forecast: number;
    projected: number;
}

/** O que regras ainda em edição puxariam no mês; `otherBudgets` aponta as sobreposições. */
export function previewBudgetRules(
    rules: BudgetRuleSet,
    otherBudgets: PlanningBudget[],
    { categories, groups, transactions, creditCardInvoices, monthKey }: Omit<BudgetComputationInput, "budgets">,
): BudgetRulesPreview {
    const context = buildBudgetRuleContext(categories, groups);
    const matched = transactions.filter((transaction) => isBudgetSpending(transaction) && matchesBudgetRules(transaction, rules, context));
    const entries = toMonthEntries(matched, monthKey, indexInvoices(creditCardInvoices), (transaction) => findMatchingBudgetIds(transaction, otherBudgets, context));

    return { entries, ...sumEntries(entries) };
}

/** Média mensal dos 3 meses anteriores a `monthKey`, arredondada para cima em reais; null sem histórico. */
export function suggestBudgetAmount(
    rules: BudgetRuleSet,
    { categories, groups, transactions, creditCardInvoices, monthKey }: Pick<BudgetComputationInput, "categories" | "groups" | "transactions" | "creditCardInvoices" | "monthKey">,
): number | null {
    const context = buildBudgetRuleContext(categories, groups);
    const invoices = indexInvoices(creditCardInvoices);
    const previousMonthKeys = new Set(Array.from({ length: SUGGESTION_MONTHS }, (_, index) => shiftMonth(monthKey, -(index + 1))));
    const total = sumValues(
        transactions.filter(
            (transaction) => isBudgetSpending(transaction) && previousMonthKeys.has(getBudgetMonthKey(transaction, invoices)) && matchesBudgetRules(transaction, rules, context),
        ),
    );

    return total > 0 ? Math.ceil(total / SUGGESTION_MONTHS) : null;
}

/** Despesas de cada orçamento por mês (o do pagamento: compra no cartão conta no mês em que a fatura vence). */
export function buildBudgetSpendingByMonth({ budgets, categories, groups, transactions, creditCardInvoices }: Omit<BudgetComputationInput, "monthKey" | "today">): Map<string, Map<string, Transaction[]>> {
    const context = buildBudgetRuleContext(categories, groups);
    const invoices = indexInvoices(creditCardInvoices);
    const byMonth = new Map<string, Map<string, Transaction[]>>();
    for (const transaction of transactions.filter(isBudgetSpending)) {
        const monthKey = getBudgetMonthKey(transaction, invoices);
        for (const budget of budgets) {
            if (!matchesBudgetRules(transaction, budget, context)) continue;
            const byBudget = byMonth.get(monthKey) ?? new Map<string, Transaction[]>();
            byBudget.set(budget.id, [...(byBudget.get(budget.id) ?? []), transaction]);
            byMonth.set(monthKey, byBudget);
        }
    }
    return byMonth;
}
