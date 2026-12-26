import { formatCurrency } from "../planning/planningTimelineUtils";
import type { GoalWalletView } from "./useGoalsPage";

interface GoalWalletsPanelProps {
    sections: GoalWalletView[];
    colorById: Map<string, string>;
}

/** Cada carteira com metas: quanto do saldo já tem destino (por meta) e quanto está livre. */
export function GoalWalletsPanel({ sections, colorById }: GoalWalletsPanelProps) {
    if (sections.length === 0) return null;

    return (
        <section className="w-full rounded-2xl border border-white/[0.08] bg-surface p-5">
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-medium text-white">Suas carteiras</h2>
                <span className="text-xs text-white/45">livre</span>
            </div>
            <ul className="mt-3 flex flex-col gap-3">
                {sections.map(({ wallet, goals, free }) => {
                    const scale = Math.max(wallet.balance, goals.reduce((sum, view) => sum + view.reserved, 0));
                    return (
                        <li key={wallet.id}>
                            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
                                <span className="min-w-0 truncate text-white/80" title={`Saldo: ${formatCurrency(wallet.balance)}`}>
                                    {wallet.name}
                                </span>
                                {free < 0 ? (
                                    <span className="shrink-0 font-medium tabular-nums text-rose-300">faltam {formatCurrency(-free)}</span>
                                ) : free === 0 ? (
                                    <span className="shrink-0 text-white/45">tudo em metas</span>
                                ) : (
                                    <span className="shrink-0 font-medium tabular-nums text-white">{formatCurrency(free)}</span>
                                )}
                            </div>
                            <div className={`flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/[0.06] ${free < 0 ? "outline outline-1 outline-rose-300/50" : ""}`} role="img" aria-label={`${wallet.name}: ${formatCurrency(Math.max(0, free))} livre`}>
                                {goals.map((view) =>
                                    view.reserved > 0 ? <span key={view.goal.id} className="h-full shrink-0" style={{ width: `${scale > 0 ? (view.reserved / scale) * 100 : 0}%`, backgroundColor: colorById.get(view.goal.id) }} title={`${view.goal.description}: ${formatCurrency(view.reserved)}`} /> : null,
                                )}
                                {free > 0 ? <span className="h-full flex-1 bg-white/[0.22]" /> : null}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
