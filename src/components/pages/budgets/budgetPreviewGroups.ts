import { getTransactionCategoryDisplay } from "../../../lib/transactionCategory";
import type { BudgetTransactionEntry } from "./budgetUtils";

export interface BudgetPreviewGroup {
    key: string;
    name: string;
    iconName: string;
    color: string | null;
    total: number;
    entries: BudgetTransactionEntry[];
}

/** Despesas puxadas pelas regras, por categoria, da maior soma para a menor. */
export function groupBudgetEntries(entries: BudgetTransactionEntry[]): BudgetPreviewGroup[] {
    const groups = new Map<string, BudgetPreviewGroup>();

    for (const entry of entries) {
        const category = getTransactionCategoryDisplay(entry.transaction.category);
        const key = `${category.displayLabel}|${category.icon}`;
        const group = groups.get(key) ?? { key, name: category.displayLabel, iconName: category.icon, color: category.color, total: 0, entries: [] };
        group.total += entry.transaction.value;
        group.entries.push(entry);
        groups.set(key, group);
    }

    return [...groups.values()].sort((a, b) => b.total - a.total);
}
