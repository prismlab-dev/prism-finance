import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";
import { formatReportCurrency } from "../planning/planningReportFormatting";
import { BUDGET_STATUS_STYLES } from "./budgetStatusStyles";
import type { BudgetProgress } from "./budgetUtils";

interface BudgetCardProps {
    progress: BudgetProgress;
    name: string;
    iconName: string;
    color: string | null;
    index: number;
    onOpen: () => void;
}

function percentOf(value: number, cap: number): string {
    return `${cap > 0 ? Math.max(0, Math.min(100, (value / cap) * 100)) : 0}%`;
}

/** Cartão enxuto da lista: gasto contra o teto, previsto e a barra. Os detalhes ficam na subpágina. */
export function BudgetCard({ progress, name, iconName, color, index, onOpen }: BudgetCardProps) {
    const { budget, spent, forecast, projected, remaining, status, usedPercent } = progress;
    const statusStyle = BUDGET_STATUS_STYLES[status];
    const Icon = getCategoryIconComponent(iconName, "expense");
    const isAlert = status !== "ok";
    const isOver = remaining < 0;
    const accent = color ?? "#ffffff";
    const stats = [
        { label: "Gasto", value: formatReportCurrency(spent), className: "text-white/85", swatch: <span aria-hidden className={`h-2 w-2 rounded-[3px] ${statusStyle.barClassName}`} /> },
        {
            label: "Previsto",
            value: forecast > 0 ? formatReportCurrency(forecast) : "—",
            className: "text-white/55",
            swatch: (
<span aria-hidden className="h-2 w-2 rounded-[3px] bg-white/25" />
            ),
        },
        { label: "Teto", value: formatReportCurrency(budget.amount), className: "text-white/55", swatch: null },
    ];

    return (
        <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
            onClick={onOpen}
            aria-label={`Abrir orçamento ${name}`}
            className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-surface text-left transition-colors hover:border-white/[0.16] focus-visible:border-white/[0.32] focus-visible:outline-none"
        >
            <span
                aria-hidden
                className="pointer-events-none absolute -left-16 -top-20 h-48 w-48 rounded-full opacity-[0.12] blur-3xl transition-opacity group-hover:opacity-[0.2]"
                style={{ backgroundColor: accent }}
            />

            <span className="relative flex flex-col gap-4 p-4 pb-3.5">
                <span className="flex min-w-0 items-center gap-3">
                    <span
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-white/80 ring-1 ring-inset ring-white/[0.06]"
                        style={color ? { color, backgroundColor: `${color}1f`, boxShadow: `inset 0 0 0 1px ${color}33` } : undefined}
                    >
                        <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-white">{name}</span>
                    <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${isAlert ? `border ${statusStyle.chipClassName}` : "text-white/45"}`}
                        title={statusStyle.label}
                    >
                        {Math.round(usedPercent)}%
                    </span>
                    <ChevronRight size={16} className="-mr-1 shrink-0 text-white/20 transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-white/60" />
                </span>

                <span className="flex flex-col gap-2.5">
                    <span className="flex items-baseline gap-2">
                        <span className={`text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums ${isOver ? statusStyle.textClassName : "text-white"}`}>
                            {formatReportCurrency(Math.abs(remaining))}
                        </span>
                        <span className="whitespace-nowrap text-sm text-white/45">{isOver ? "acima do teto" : "restam"}</span>
                    </span>

                    <span
                        className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/[0.06]"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={budget.amount}
                        aria-valuenow={spent}
                        aria-label={`Gasto ${formatReportCurrency(spent)}, previsto ${formatReportCurrency(forecast)}, teto ${formatReportCurrency(budget.amount)}`}
                    >
                        {spent > 0 ? <span className={`h-full shrink-0 rounded-full ${statusStyle.barClassName}`} style={{ width: percentOf(spent, budget.amount) }} /> : null}
                        {projected > spent && spent < budget.amount ? (
                            <span className="h-full shrink-0 rounded-full bg-white/25" style={{ width: percentOf(projected - spent, budget.amount) }} />
                        ) : null}
                    </span>
                </span>
            </span>

            <span className="relative grid grid-cols-3 border-t border-white/[0.06] bg-white/[0.015]">
                {stats.map((stat, statIndex) => (
                    <span key={stat.label} className={`flex min-w-0 flex-col gap-0.5 px-4 py-2.5 ${statIndex > 0 ? "border-l border-white/[0.06]" : ""}`}>
                        <span className="flex items-center gap-1.5 text-[11px] text-white/40">
                            {stat.swatch}
                            {stat.label}
                        </span>
                        <span className={`truncate text-[13px] font-medium tabular-nums ${stat.className}`}>{stat.value}</span>
                    </span>
                ))}
            </span>
        </motion.button>
    );
}
