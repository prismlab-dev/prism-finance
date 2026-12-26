import type { PlanningBudget, TransactionGroup } from "../../../context/FinanceContext";
import { countedValue } from "../../../context/finance/teamExpense";
import { roundToCents } from "../../../lib/primitives";
import { getTransactionCategoryDisplay } from "../../../lib/transactionCategory";
import type { BudgetsOverview } from "./budgetUtils";

const RECURRING_COLOR = "color-mix(in oklab, var(--color-white) 50%, transparent)";
const ONE_OFF_COLOR = "color-mix(in oklab, var(--color-white) 26%, transparent)";

export interface DistributionItem {
    id: string;
    name: string;
    /** Orçamento, ou "Recorrente"/"Avulsa" fora deles. */
    detail: string;
    value: number;
    color: string;
    isForecast: boolean;
    isExceeded: boolean;
}

export interface BudgetDistribution {
    covered: DistributionItem[];
    outside: DistributionItem[];
    coveredTotal: number;
    outsideTotal: number;
    income: number;
    /** Quanto ainda cabe nos orçamentos. */
    unused: number;
    hasBudgets: boolean;
}

const sum = (items: DistributionItem[]) => roundToCents(items.reduce((total, item) => total + item.value, 0));

/** Cada despesa do mês uma vez: dentro de orçamento (agrupada por ele) ou fora (recorrentes antes das avulsas). */
export function buildBudgetDistribution(
    overview: BudgetsOverview,
    groups: TransactionGroup[],
    budgetNameById: Map<string, string>,
    colorOf: (budget: PlanningBudget) => string,
): BudgetDistribution {
    const progressById = new Map(overview.progresses.map((progress) => [progress.budget.id, progress]));
    const recurringGroupIds = new Set(groups.filter((group) => group.transactionMode === "recurring").map((group) => group.id));
    const covered: (DistributionItem & { budgetId: string })[] = [];
    const outside: (DistributionItem & { isRecurring: boolean })[] = [];

    for (const { transaction, isForecast, alsoInBudgetIds } of overview.monthEntries) {
        const value = countedValue(transaction);
        if (value <= 0) continue;
        const item = { id: transaction.id, name: transaction.description || getTransactionCategoryDisplay(transaction.category).displayLabel, value, isForecast };
        const progress = progressById.get(alsoInBudgetIds[0]);

        if (progress) {
            const names = alsoInBudgetIds.map((id) => budgetNameById.get(id) ?? "Orçamento");
            covered.push({ ...item, budgetId: progress.budget.id, detail: names.join(" e "), color: colorOf(progress.budget), isExceeded: progress.status === "exceeded" });
        } else {
            const isRecurring = recurringGroupIds.has(transaction.groupId);
            outside.push({ ...item, isRecurring, detail: isRecurring ? "Recorrente" : "Avulsa", color: isRecurring ? RECURRING_COLOR : ONE_OFF_COLOR, isExceeded: false });
        }
    }

    const budgetTotals = new Map<string, number>();
    for (const item of covered) budgetTotals.set(item.budgetId, (budgetTotals.get(item.budgetId) ?? 0) + item.value);
    covered.sort((a, b) => (budgetTotals.get(b.budgetId) ?? 0) - (budgetTotals.get(a.budgetId) ?? 0) || a.budgetId.localeCompare(b.budgetId) || b.value - a.value);
    outside.sort((a, b) => Number(b.isRecurring) - Number(a.isRecurring) || b.value - a.value);

    return { covered, outside, coveredTotal: sum(covered), outsideTotal: sum(outside), income: overview.income, unused: overview.remainingInCaps, hasBudgets: overview.progresses.length > 0 };
}
