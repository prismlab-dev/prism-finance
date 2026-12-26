import { CircleCheck } from "lucide-react";
import type { WishItem } from "../../../context/FinanceContext";
import { parseAppDate } from "../../../lib/localDate";
import { formatCurrency } from "../planning/planningTimelineUtils";

const DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export function GoalHistoryList({ goals }: { goals: WishItem[] }) {
    return (
        <ul className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.05]">
            {goals.map((goal) => {
                const completedAt = goal.completedAt ? parseAppDate(goal.completedAt) : null;

                return (
                    <li key={goal.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm text-white/50">
                        <CircleCheck size={15} className="shrink-0 text-emerald-300/60" />
                        <span className="min-w-0 grow truncate">{goal.description}</span>
                        <span className="tabular-nums">{formatCurrency(goal.paidAmount ?? goal.value)}</span>
                        {completedAt ? <span className="text-xs text-white/35">{DATE_FORMATTER.format(completedAt)}</span> : null}
                    </li>
                );
            })}
        </ul>
    );
}
