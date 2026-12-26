import { countedValue } from "../teamExpense";
import { buildBudgetRuleContext, matchesBudgetRules } from "../budgetRules";
import type { Category, PlanningBudget, Transaction, TransactionGroup, WishItem } from "../domainTypes";

export type FeasibilitySuggestion =
    | { kind: "budget"; budgetId: string; name: string; excess: number }
    | { kind: "category"; categoryId: string; excess: number }
    | { kind: "date"; monthKey: string };

const SURPLUS_MONTHS = 3;
const CATEGORY_MONTHS = 6;
const MAX_SUGGESTIONS = 3;
const MAX_DATE_MONTHS = 600;

const cents = (value: number) => Math.round(value * 100) / 100;
const monthOf = (transaction: Transaction) => transaction.date.slice(0, 7);

function monthIndex(monthKey: string): number {
    const [year, month] = monthKey.split("-").map(Number);
    return year * 12 + month - 1;
}

function shiftMonth(monthKey: string, offset: number): string {
    const index = monthIndex(monthKey) + offset;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

function lastClosedMonths(currentMonthKey: string, count: number): string[] {
    return Array.from({ length: count }, (_, i) => shiftMonth(currentMonthKey, -(i + 1)));
}

/** Só dinheiro realizado: pago, ou lançado na fatura do cartão (conta pela data da compra). */
function isRealized(transaction: Transaction): boolean {
    if (transaction.isProjected || transaction.isNonCashSettlement || transaction.systemKind === "invoice_payment") return false;
    if (transaction.status === "paid") return true;
    return Boolean(transaction.creditCardId) && transaction.commitment !== "forecast" && transaction.status !== "cancelled" && transaction.status !== "skipped";
}

/** Mês em que a meta começa a guardar: o escolhido ou o mês em que foi criada. */
export function goalStartMonth(goal: Pick<WishItem, "startMonth" | "createdAt">): string {
    return goal.startMonth ?? goal.createdAt.slice(0, 7);
}

/** Primeiro mês com parcela: o início da meta, ou o mês atual se ela já começou. */
export function firstSavingMonth(goal: Pick<WishItem, "startMonth" | "createdAt">, currentMonthKey: string): string {
    const start = goalStartMonth(goal);
    return start > currentMonthKey ? start : currentMonthKey;
}

/** Fração do alvo que deveria estar guardada ao fim do mês atual, num ritmo linear do início ao mês alvo (inclusive). */
export function expectedProgress(goal: Pick<WishItem, "startMonth" | "createdAt" | "targetMonth">, currentMonthKey: string): number | null {
    if (!goal.targetMonth) return null;
    const start = monthIndex(goalStartMonth(goal));
    const total = Math.max(1, monthIndex(goal.targetMonth) - start + 1);
    return Math.min(1, Math.max(0, (monthIndex(currentMonthKey) - start + 1) / total));
}

export function monthlyNeeded(goal: WishItem, balance: number, currentMonthKey: string): number | null {
    if (!goal.targetMonth) return null;
    // Conta o mês final: de Mar a Mai são 3 parcelas (Mar, Abr, Mai).
    const months = Math.max(1, monthIndex(goal.targetMonth) - monthIndex(firstSavingMonth(goal, currentMonthKey)) + 1);
    return cents(Math.max(0, goal.value - balance) / months);
}

export function averageMonthlySurplus(transactions: Transaction[], currentMonthKey: string): number {
    const months = new Set(lastClosedMonths(currentMonthKey, SURPLUS_MONTHS));
    let net = 0;
    for (const t of transactions) {
        if (!months.has(monthOf(t)) || !isRealized(t)) continue;
        if (t.type === "income" && t.status === "paid") net += countedValue(t);
        else if (t.type === "spending") net -= countedValue(t);
    }
    return cents(net / SURPLUS_MONTHS);
}

type ExcessSuggestion = Extract<FeasibilitySuggestion, { excess: number }>;

function budgetSuggestions(budgets: PlanningBudget[], transactions: Transaction[], categories: Category[], groups: TransactionGroup[], currentMonthKey: string): ExcessSuggestion[] {
    const context = buildBudgetRuleContext(categories, groups);
    const months = lastClosedMonths(currentMonthKey, 3);
    const result: ExcessSuggestion[] = [];
    for (const budget of budgets) {
        const excesses = months
            .map((m) => transactions.filter((t) => t.type === "spending" && isRealized(t) && monthOf(t) === m && matchesBudgetRules(t, budget, context)).reduce((sum, t) => sum + countedValue(t), 0) - budget.amount)
            .filter((excess) => excess > 0);
        if (excesses.length) result.push({ kind: "budget", budgetId: budget.id, name: budget.name, excess: cents(excesses.reduce((a, b) => a + b, 0) / excesses.length) });
    }
    return result.sort((a, b) => b.excess - a.excess);
}

function categorySuggestions(transactions: Transaction[], currentMonthKey: string): ExcessSuggestion[] {
    const lastClosed = shiftMonth(currentMonthKey, -1);
    const months = new Set(Array.from({ length: CATEGORY_MONTHS }, (_, i) => shiftMonth(currentMonthKey, -(i + 2))));
    const totals = new Map<string, number>();
    const current = new Map<string, number>();
    for (const t of transactions) {
        if (t.type !== "spending" || !t.categoryId || !isRealized(t)) continue;
        const target = months.has(monthOf(t)) ? totals : monthOf(t) === lastClosed ? current : null;
        target?.set(t.categoryId, (target.get(t.categoryId) ?? 0) + countedValue(t));
    }
    const result: ExcessSuggestion[] = [];
    for (const [categoryId, spent] of current) {
        const excess = cents(spent - (totals.get(categoryId) ?? 0) / CATEGORY_MONTHS);
        if (excess > 0) result.push({ kind: "category", categoryId, excess });
    }
    return result.sort((a, b) => b.excess - a.excess);
}

export function assessGoalFeasibility(input: {
    goal: WishItem;
    balance: number;
    otherGoalsMonthly: number;
    surplus: number;
    budgets: PlanningBudget[];
    categories: Category[];
    groups?: TransactionGroup[];
    transactions: Transaction[];
    currentMonthKey: string;
}): { monthly: number | null; fits: boolean; shortfall: number; suggestions: FeasibilitySuggestion[] } {
    const { goal, balance, otherGoalsMonthly, surplus, budgets, categories, groups = [], transactions, currentMonthKey } = input;
    const monthly = monthlyNeeded(goal, balance, currentMonthKey);
    if (monthly === null) return { monthly, fits: true, shortfall: 0, suggestions: [] };

    // Parte desta meta no que não cabe na sobra: nunca mais que a parcela dela (as outras metas ficam de fora).
    const shortfall = cents(Math.min(monthly, Math.max(0, monthly + otherGoalsMonthly - surplus)));
    if (shortfall === 0) return { monthly, fits: true, shortfall, suggestions: [] };

    const suggestions: FeasibilitySuggestion[] = [...budgetSuggestions(budgets, transactions, categories, groups, currentMonthKey), ...categorySuggestions(transactions, currentMonthKey)].slice(0, MAX_SUGGESTIONS - 1);
    const available = surplus - otherGoalsMonthly;
    if (available > 0) {
        const months = Math.min(MAX_DATE_MONTHS, Math.max(1, Math.ceil(Math.max(0, goal.value - balance) / available - 1e-9)));
        suggestions.push({ kind: "date", monthKey: shiftMonth(currentMonthKey, months - 1) });
    }
    return { monthly, fits: false, shortfall, suggestions };
}
