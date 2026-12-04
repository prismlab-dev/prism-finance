import { motion } from "framer-motion";
import { formatReportCurrency } from "../planning/planningReportFormatting";
import { BUDGET_STATUS_STYLES } from "./budgetStatusStyles";
import type { BudgetStatus, BudgetsOverview } from "./budgetUtils";

const STATUS_ORDER: BudgetStatus[] = ["exceeded", "at_risk", "warning", "ok"];

interface BudgetsOverviewPanelProps {
    overview: BudgetsOverview;
}

/** Quanto ainda cabe nos tetos, como o mês fecha no caixa (receitas − feitas − previstas − resto dos tetos; cartão entra pela fatura que vence no mês) e a situação de cada status. */
export function BudgetsOverviewPanel({ overview }: BudgetsOverviewPanelProps) {
    const { progresses, cashSpent: posted, cashForecast: forecast, remainingInCaps, income } = overview;
    const leftover = income - posted - forecast - remainingInCaps;
    const isShort = leftover < 0;

    const flow = [
        { key: "posted", label: "Despesas feitas", value: posted, swatch: "bg-white", valueClassName: "text-white" },
        { key: "forecast", label: "Despesas previstas", value: forecast, swatch: "bg-white/40", valueClassName: "text-white/55" },
        { key: "caps", label: "A gastar nos tetos", value: remainingInCaps, swatch: "ring-1 ring-inset ring-white/40", valueClassName: "text-white/55" },
    ];
    const flowTotal = Math.max(income, posted + forecast + remainingInCaps);
    const statusCounts = STATUS_ORDER.map((status) => ({ status, count: progresses.filter((progress) => progress.status === status).length }));

    return (
        <motion.aside
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="w-full rounded-2xl border border-white/[0.08] bg-surface p-5"
        >
            <p className="text-3xl font-semibold spline-sans-mono tabular-nums tracking-tight text-white">{formatReportCurrency(remainingInCaps)}</p>
            <p className="mt-0.5 text-sm text-white/55">para gastar dentro dos tetos</p>

            <div className="mt-5 border-t border-white/[0.08] pt-4">
                <div className="flex items-baseline justify-between gap-3 text-xs text-white/40">
                    <span>Receitas</span>
                    <span className="spline-sans-mono tabular-nums text-white/70">{formatReportCurrency(income)}</span>
                </div>
                {flowTotal > 0 ? (
                    <div className="mt-3 flex h-2.5 gap-0.5" aria-hidden>
                        {flow.map((item) =>
                            item.value > 0 ? <span key={item.key} className={`rounded-[3px] ${item.swatch}`} style={{ flexGrow: item.value }} /> : null,
                        )}
                        {leftover > 0 ? <span className="rounded-[3px] bg-emerald-400" style={{ flexGrow: leftover }} /> : null}
                    </div>
                ) : null}

                <dl className="mt-3 text-sm">
                    {flow.map((item) => (
                        <div key={item.key} className="flex items-baseline justify-between gap-3 py-1.5 text-white/55">
                            <dt className="flex items-center gap-2">
                                <span aria-hidden className={`h-2 w-2 shrink-0 rounded-[2px] ${item.swatch}`} />
                                {item.label}
                            </dt>
                            <dd className={`whitespace-nowrap spline-sans-mono tabular-nums ${item.valueClassName}`}>− {formatReportCurrency(item.value)}</dd>
                        </div>
                    ))}
                    <div className="mt-1 flex items-baseline justify-between gap-3 pt-1.5 font-medium text-white">
                        <dt className="flex items-center gap-2">
                            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-[2px] ${isShort ? "bg-red-400" : "bg-emerald-400"}`} />
                            {isShort ? "Falta prevista" : "Sobra prevista"}
                        </dt>
                        <dd className={`text-base font-semibold spline-sans-mono tabular-nums ${isShort ? "text-red-300" : "text-emerald-300"}`}>{formatReportCurrency(Math.abs(leftover))}</dd>
                    </div>
                </dl>
            </div>

            <div className="mt-5 border-t border-white/[0.08] pt-4">
                <div className="flex h-1.5 gap-0.5" aria-hidden>
                    {statusCounts.map(({ status, count }) =>
                        count > 0 ? <span key={status} className={`rounded-full ${BUDGET_STATUS_STYLES[status].dotClassName}`} style={{ flexGrow: count }} /> : null,
                    )}
                </div>
                <ul className="mt-3 grid gap-2">
                    {statusCounts.map(({ status, count }) => (
                        <li key={status} className="flex items-center gap-2 text-sm text-white/55">
                            <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${BUDGET_STATUS_STYLES[status].dotClassName}`} />
                            {BUDGET_STATUS_STYLES[status].label}
                            <span className="ml-auto font-medium spline-sans-mono tabular-nums text-white">{count}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </motion.aside>
    );
}
