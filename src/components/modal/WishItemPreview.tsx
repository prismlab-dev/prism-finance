import { useFinanceCategories, useFinanceGoalBalances, type WishItem } from "../../context/FinanceContext";
import { firstSavingMonth, monthlyNeeded } from "../../context/finance/goals/goalPlanning";
import { getCurrentMonthKey } from "../../lib/monthKey";
import { WISH_ITEM_PRIORITY_OPTIONS } from "../../lib/wishlistPriority";
import { formatGoalMonth } from "../pages/goals/goalFormat";
import { GoalPreviewItem, GoalProgressBar } from "../pages/goals/GoalPreview";
import { formatCurrency } from "../pages/planning/planningTimelineUtils";
import { PreviewFigure } from "./RegistryModal";

/** Coluna "Como vai ficar" da meta: o cartão e quanto guardar por mês até o mês alvo. */
export function WishItemPreview({ draft }: { draft: WishItem }) {
    const category = useFinanceCategories().find((item) => item.id === draft.categoryId);
    const balance = useFinanceGoalBalances().get(draft.id)?.balance ?? 0;
    const currentMonthKey = getCurrentMonthKey();
    const monthly = monthlyNeeded(draft, balance, currentMonthKey);
    const priority = WISH_ITEM_PRIORITY_OPTIONS.find((option) => option.value === draft.priority);
    const firstMonth = firstSavingMonth(draft, currentMonthKey);
    const remaining = Math.max(0, draft.value - balance);

    const monthlySub = () => {
        if (!draft.targetMonth) return "Escolha um mês alvo para ver a parcela.";
        if (draft.value <= 0) return "Informe o valor da meta.";
        if (remaining === 0) return "O valor já está guardado.";
        if (draft.targetMonth < firstMonth) return "O mês alvo vem antes do começo: conta como uma parcela só.";
        return `de ${formatGoalMonth(firstMonth)} até ${formatGoalMonth(draft.targetMonth)}`;
    };

    return (
        <>
            <GoalPreviewItem goal={draft} title={draft.description || "Nova meta"} sub={[category?.name, priority ? `prioridade ${priority.label.toLowerCase()}` : null].filter(Boolean).join(", ")} value={formatCurrency(draft.value)} />
            <PreviewFigure label="Guardar por mês" value={monthly === null || draft.value <= 0 ? "Sem parcela" : formatCurrency(monthly)} sub={monthlySub()} />
            {balance > 0 ? (
                <>
                    <PreviewFigure label="Já guardado" value={formatCurrency(balance)} sub={remaining > 0 ? `faltam ${formatCurrency(remaining)}` : undefined} />
                    <GoalProgressBar before={balance} after={balance} target={draft.value} note={`de ${formatCurrency(draft.value)}`} />
                </>
            ) : null}
        </>
    );
}
