import { useMemo } from "react";
import { SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, useFinanceCategories, type Category } from "../../context/FinanceContext";
import type { ComboboxOptionBase } from "../transactions/SingleSelectCombobox";

export interface GoalCategoryOption extends ComboboxOptionBase {
    category: Category;
    level: 0 | 1;
    /** "Casa › Eletrodomésticos" para o chip. */
    path: string;
}

const byName = (a: Category, b: Category) => a.name.localeCompare(b.name, "pt-BR");

/** Categorias de despesa ativas, cada raiz seguida das subcategorias. */
export function useGoalCategoryOptions(): GoalCategoryOption[] {
    const categories = useFinanceCategories();
    return useMemo(() => {
        const available = categories.filter((category) => category.type === "expense" && category.id !== SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID && category.isActive);
        const option = (category: Category, parent: Category | null): GoalCategoryOption => ({
            id: category.id,
            label: category.name,
            searchText: parent ? `${category.name} ${parent.name}` : category.name,
            category,
            level: parent ? 1 : 0,
            path: parent ? `${parent.name} › ${category.name}` : category.name,
        });
        return available
            .filter((category) => !category.parentId)
            .sort(byName)
            .flatMap((root) => [option(root, null), ...available.filter((category) => category.parentId === root.id).sort(byName).map((child) => option(child, root))]);
    }, [categories]);
}
