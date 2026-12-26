import { ChevronRight } from "lucide-react";
import type { ResolvedTransactionCategory } from "../../context/FinanceContext";
import { getTransactionCategoryDisplayLabel } from "../../lib/transactionCategory";

/** "Categoria › Subcategoria" com o chevron do lucide; sem pai, só o nome. */
export function CategoryPathLabel({ category }: { category: Pick<ResolvedTransactionCategory, "label" | "parentLabel"> }) {
    if (!category.parentLabel) return <>{category.label}</>;
    return (
        <span className="inline-flex min-w-0 max-w-full items-center gap-1">
            <span className="truncate">{category.parentLabel}</span>
            <ChevronRight size={12} className="shrink-0 opacity-60" aria-label="›" />
            <span className="truncate">{getTransactionCategoryDisplayLabel(category)}</span>
        </span>
    );
}
