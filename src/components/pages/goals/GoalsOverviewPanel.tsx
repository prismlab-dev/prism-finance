import { motion } from "framer-motion";
import { formatCurrency } from "../planning/planningTimelineUtils";
import type { GoalView } from "./useGoalsPage";

interface GoalsOverviewPanelProps {
    goals: { view: GoalView; color: string }[];
    surplus: number;
    totalMonthly: number;
    free: number;
    onOpen: (goalId: string) => void;
}

function percentOf(value: number, scale: number): string {
    return `${scale > 0 ? Math.max(0, Math.min(100, (value / scale) * 100)) : 0}%`;
}

/** Soma do guardado contra os alvos, o que as metas pedem por mês contra a sobra, e cada meta. */
export function GoalsOverviewPanel({ goals, surplus, totalMonthly, free, onOpen }: GoalsOverviewPanelProps) {
    const saved = goals.reduce((sum, { view }) => sum + view.balance, 0);
    const target = goals.reduce((sum, { view }) => sum + view.goal.value, 0);
    const shortfall = Math.max(0, totalMonthly - surplus);
    const facts = [
        { label: "Por mês, todas", value: formatCurrency(totalMonthly), className: "text-white" },
        { label: "Sobra média", value: formatCurrency(surplus), className: surplus > 0 ? "text-emerald-300" : "text-white" },
        { label: "Livre nas carteiras", value: formatCurrency(free), className: "text-white" },
        { label: "Faltam por mês", value: formatCurrency(shortfall), className: shortfall > 0 ? "text-rose-300" : "text-white/45" },
    ];

    return (
        <motion.aside
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="w-full rounded-2xl border border-white/[0.08] bg-surface p-5"
        >
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-medium text-white">Guardado em metas</h2>
                <span className="text-xs tabular-nums text-white/45">{target > 0 ? Math.round((saved / target) * 100) : 0}%</span>
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-white">
                {formatCurrency(saved)} <span className="text-xs font-normal tracking-normal text-white/45">de {formatCurrency(target)}</span>
            </p>

            <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={saved} aria-label="Guardado em todas as metas">
                {goals.map(({ view, color }) => (view.balance > 0 ? <span key={view.goal.id} className="h-full shrink-0" style={{ width: percentOf(view.balance, target), backgroundColor: color }} /> : null))}
            </div>

            <dl className="mt-4 flex flex-col gap-1.5 text-xs">
                {facts.map((fact) => (
                    <div key={fact.label} className="flex items-baseline justify-between gap-3">
                        <dt className="truncate text-white/45">{fact.label}</dt>
                        <dd className={`shrink-0 font-medium tabular-nums ${fact.className}`}>{fact.value}</dd>
                    </div>
                ))}
            </dl>

            {goals.length > 0 ? (
                <ul className="-mx-2 mt-4 border-t border-white/[0.06] pt-2">
                    {goals.map(({ view, color }) => (
                        <li key={view.goal.id}>
                            <button type="button" onClick={() => onOpen(view.goal.id)} className="group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06] focus-visible:outline-none">
                                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                <span className="min-w-0 flex-1 truncate text-white/80 group-hover:text-white">{view.goal.description || "Sem nome"}</span>
                                <span aria-hidden className="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-white/[0.06]">
                                    <span className="block h-full rounded-full" style={{ width: percentOf(view.balance, view.goal.value), backgroundColor: color }} />
                                </span>
                                <span className="w-8 shrink-0 text-right tabular-nums text-white/45">{view.goal.value > 0 ? Math.round((view.balance / view.goal.value) * 100) : 0}%</span>
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
        </motion.aside>
    );
}
