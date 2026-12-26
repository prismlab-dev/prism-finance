import { shiftMonth } from "../../../lib/monthKey";
import type { InheritedExpenseItem } from "./planningTimelineTypes";

export type PlanningTableId = "income" | "budgets" | "expense" | "invoice" | "goals" | "simulations" | "transfers";

/** Chave de "tabela ignorada neste mês" em `planning.ignoredPlanningTables`. */
export function toTableMonthKey(monthKey: string, table: PlanningTableId): string {
    return `${monthKey}:${table}`;
}

export function getIgnoredTables(keys: string[], monthKey: string): Set<PlanningTableId> {
    return new Set(keys.filter((key) => key.startsWith(`${monthKey}:`)).map((key) => key.slice(monthKey.length + 1) as PlanningTableId));
}

export function getInheritedTable(item: Pick<InheritedExpenseItem, "source">): "expense" | "invoice" | "transfers" {
    if (item.source === "transfer") return "transfers";
    return item.source === "invoice" ? "invoice" : "expense";
}

/** Os itens como entram na conta: a escolha do próprio item e a da tabela dele. */
export function countedInheritedItems(items: InheritedExpenseItem[], ignoredTables: Set<PlanningTableId>): InheritedExpenseItem[] {
    return items.map((item) => (ignoredTables.has(getInheritedTable(item)) ? { ...item, isDisabled: true } : item));
}

/** A chave com o mês desliga só a parcela daquele mês; o id puro (formato antigo) desliga todas. */
export function isSimulatedExpenseDisabled(disabledIds: Set<string>, expenseId: string, monthKey: string): boolean {
    return disabledIds.has(expenseId) || disabledIds.has(`${expenseId}:${monthKey}`);
}

export function toggleSimulatedExpenseKey(disabledIds: string[], expense: { id: string; monthKey: string; installmentCount?: number }, monthKey: string): string[] {
    const next = new Set(disabledIds);
    const key = expense.installmentCount ? `${expense.id}:${monthKey}` : expense.id;

    if (expense.installmentCount && next.delete(expense.id)) {
        for (let index = 0; index < expense.installmentCount; index += 1) next.add(`${expense.id}:${shiftMonth(expense.monthKey, index)}`);
        next.delete(key);
    } else if (!next.delete(key)) {
        next.add(key);
    }

    return Array.from(next);
}

export function withoutSimulatedExpense(disabledIds: string[], expenseId: string): string[] {
    return disabledIds.filter((id) => id !== expenseId && !id.startsWith(`${expenseId}:`));
}
