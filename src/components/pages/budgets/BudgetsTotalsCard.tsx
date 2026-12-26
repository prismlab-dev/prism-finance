import { formatReportCurrency } from "../planning/planningReportFormatting";
import type { BudgetsOverview } from "./budgetUtils";

const FORECAST_HATCH = { maskImage: "repeating-linear-gradient(-45deg, #000 0 2px, transparent 2px 5px)", WebkitMaskImage: "repeating-linear-gradient(-45deg, #000 0 2px, transparent 2px 5px)" };

function percentOf(value: number, scale: number): string {
    return `${scale > 0 ? Math.max(0, Math.min(100, (value / scale) * 100)) : 0}%`;
}

/** Totais de todos os orçamentos do mês: tetos somados contra o gasto e o previsto. Uma despesa em dois orçamentos conta uma vez. */
export function BudgetsTotalsCard({ overview }: { overview: BudgetsOverview }) {
    const { budgeted, spent, projected, progresses } = overview;
    const forecast = projected - spent;
    const overrun = progresses.reduce((sum, progress) => sum + Math.max(0, -progress.remaining), 0);
    const scale = Math.max(budgeted, projected);
    const usedShare = budgeted > 0 ? Math.round((spent / budgeted) * 100) : 0;

    const rows = [
        { label: "Tetos somados", value: formatReportCurrency(budgeted), className: "text-white" },
        { label: "Gasto nos orçamentos", value: formatReportCurrency(spent), className: "text-white" },
        { label: "Previsto nos orçamentos", value: forecast > 0 ? formatReportCurrency(forecast) : "—", className: "text-white/55" },
        ...(overrun > 0 ? [{ label: "Acima dos tetos", value: formatReportCurrency(overrun), className: "text-red-300" }] : []),
    ];

    return (
        <section className="w-full rounded-2xl border border-white/[0.08] bg-surface p-5">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-xs text-white/40">Todos os orçamentos</p>
                <p className="text-xs text-white/55">
                    <span className="spline-sans-mono tabular-nums text-white">{usedShare}%</span> dos tetos gastos
                </p>
            </div>

            <div
                className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/[0.06]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={budgeted}
                aria-valuenow={spent}
                aria-label={`Gasto ${formatReportCurrency(spent)} e previsto ${formatReportCurrency(forecast)} de ${formatReportCurrency(budgeted)} em tetos`}
            >
                {spent > 0 ? <span className="h-full shrink-0 rounded-full bg-white" style={{ width: percentOf(spent, scale) }} /> : null}
                {forecast > 0 ? (
                    <span className="relative h-full shrink-0 rounded-full bg-white/10" style={{ width: percentOf(forecast, scale) }}>
                        <span className="absolute inset-0 bg-white/60" style={FORECAST_HATCH} />
                    </span>
                ) : null}
            </div>

            <dl className="mt-4 grid gap-2 text-sm">
                {rows.map((row) => (
                    <div key={row.label} className="flex items-baseline justify-between gap-3">
                        <dt className="text-white/55">{row.label}</dt>
                        <dd className={`whitespace-nowrap spline-sans-mono tabular-nums ${row.className}`}>{row.value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
