import type { TeamExpenseEntry } from "../../../context/teamTypes";
import { formatReportCurrency } from "../planning/planningReportFormatting";

/** A despesa, para quem vai e a parte de quem deve: igual antes e depois do aviso. */
export function TeamShareClaimSummary({ expense, payerName, teamName, amount }: { expense: TeamExpenseEntry; payerName: string; teamName: string; amount: number }) {
    const title = expense.title || "Sem descrição";
    const formatted = formatReportCurrency(amount);
    const comma = formatted.lastIndexOf(",");

    return (
        <>
            <div className="flex shrink-0 items-center gap-2.5 rounded-xl border border-white/[0.09] p-3">
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold uppercase text-black/85" style={{ backgroundColor: expense.category?.color ?? "#9CA3AF" }}>
                    {title.charAt(0)}
                </span>
                <div className="min-w-0 leading-tight">
                    <p className="truncate text-sm font-medium">{title}</p>
                    <p className="truncate text-xs text-white/50">{expense.category?.name ?? "Sem categoria"} · para {payerName}</p>
                </div>
            </div>
            <div className="shrink-0">
                <p className="font-mono text-[44px] font-medium leading-tight tracking-tight tabular-nums">
                    {formatted.slice(0, comma)}
                    <span className="text-white/40">{formatted.slice(comma)}</span>
                </p>
                <p className="mt-1 text-xs text-white/50">Sua parte em {teamName}</p>
            </div>
        </>
    );
}
