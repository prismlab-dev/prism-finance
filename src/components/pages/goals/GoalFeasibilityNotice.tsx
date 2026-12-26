import { ChevronDown, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useFinanceCategories } from "../../../context/FinanceContext";
import type { FeasibilitySuggestion } from "../../../context/finance/goals/goalPlanning";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { formatGoalMonth } from "./goalFormat";

interface GoalFeasibilityNoticeProps {
    shortfall: number;
    suggestions: FeasibilitySuggestion[];
}

export function GoalFeasibilityNotice({ shortfall, suggestions }: GoalFeasibilityNoticeProps) {
    const [open, setOpen] = useState(false);
    const categories = useFinanceCategories();

    const describe = (suggestion: FeasibilitySuggestion) => {
        if (suggestion.kind === "budget") return `Segurar o orçamento "${suggestion.name}", que passou do teto em média ${formatCurrency(suggestion.excess)}.`;
        if (suggestion.kind === "category") return `Gastar menos em ${categories.find((category) => category.id === suggestion.categoryId)?.name ?? "uma categoria"}: ${formatCurrency(suggestion.excess)} acima da média no último mês.`;
        return `Sem cortes, a meta cabe na sua sobra em ${formatGoalMonth(suggestion.monthKey)}.`;
    };

    return (
        <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.07] text-xs text-amber-100">
            <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2 text-left">
                <TriangleAlert size={14} className="shrink-0" />
                <span className="grow">Faltam {formatCurrency(shortfall)}/mês na sua sobra. Ver como caber</span>
                <ChevronDown size={14} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open ? (
                <ul className="space-y-1.5 border-t border-amber-400/15 px-3 py-2 text-amber-100/85">
                    {suggestions.length === 0 ? <li>Sua sobra média atual não cobre as metas. Reveja o valor ou o mês alvo.</li> : suggestions.map((suggestion, index) => <li key={index}>{describe(suggestion)}</li>)}
                </ul>
            ) : null}
        </div>
    );
}
