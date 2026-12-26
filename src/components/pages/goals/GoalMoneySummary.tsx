import { monthlyNeeded } from "../../../context/finance/goals/goalPlanning";
import { PreviewFigure } from "../../modal/RegistryModal";
import { formatCurrency, getCurrentMonthKey } from "../planning/planningTimelineUtils";
import { formatGoalMonth } from "./goalFormat";
import { GoalPreviewItem, GoalProgressBar } from "./GoalPreview";
import type { GoalView } from "./useGoalsPage";

interface GoalMoneySummaryProps {
    view: GoalView;
    /** Movimento com sinal (tirar é negativo); zero enquanto o valor não vale. */
    delta: number;
    walletName: string | null;
    /** Livre da carteira antes do movimento. */
    free: number;
}

/** "Como vai ficar" de guardar ou tirar: o guardado, o livre da carteira e a parcela. */
export function GoalMoneySummary({ view, delta, walletName, free }: GoalMoneySummaryProps) {
    const { goal, balance } = view;
    const after = Math.max(0, balance + delta);
    const currentMonthKey = getCurrentMonthKey();
    const monthly = monthlyNeeded(goal, after, currentMonthKey);
    const monthlyBefore = monthlyNeeded(goal, balance, currentMonthKey);
    const was = (value: number) => (delta ? `era ${formatCurrency(value)}` : undefined);
    const until = goal.targetMonth ? `até ${formatGoalMonth(goal.targetMonth)}` : "sem mês alvo";

    return (
        <>
            <GoalPreviewItem goal={goal} title={goal.description || "Sem nome"} sub={until} value={formatCurrency(goal.value)} />
            <PreviewFigure label="Guardado na meta" value={formatCurrency(after)} sub={was(balance)} />
            <GoalProgressBar before={balance} after={after} target={goal.value} note={`faltam ${formatCurrency(Math.max(0, goal.value - after))}`} />
            {walletName ? <PreviewFigure label={`Livre em ${walletName}`} value={formatCurrency(free - delta)} sub={was(free)} /> : null}
            {monthly !== null && monthlyBefore !== null ? <PreviewFigure label="Guardar por mês" value={formatCurrency(monthly)} sub={delta ? `era ${formatCurrency(monthlyBefore)}, ${until}` : until} /> : null}
        </>
    );
}
