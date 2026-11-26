import { CalendarClock, Check, ExternalLink, Pencil } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { useFinanceActions } from "../../../context/FinanceContext";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { GoalFeasibilityNotice } from "./GoalFeasibilityNotice";
import { formatGoalMonth } from "./goalFormat";
import type { GoalView } from "./useGoalsPage";

const HEADER_OPTIONS: { value: boolean | null; label: string }[] = [
    { value: null, label: "Padrão" },
    { value: true, label: "Sim" },
    { value: false, label: "Não" },
];

interface GoalCardProps {
    view: GoalView;
    color: string;
    onEdit: () => void;
    onComplete: () => void;
    onContextMenu: (event: MouseEvent) => void;
    /** Desejos sem carteira: sem progresso guardado nem interruptor do saldo. */
    compact?: boolean;
}

export function GoalCard({ view, color, onEdit, onComplete, onContextMenu, compact = false }: GoalCardProps) {
    const { addWishItem } = useFinanceActions();
    const { goal, balance, feasibility } = view;
    const [headerPending, setHeaderPending] = useState(false);
    const [headerError, setHeaderError] = useState<string | null>(null);
    const link = goal.link?.trim() ? (/^https?:\/\//i.test(goal.link) ? goal.link : `https://${goal.link}`) : null;

    const setCountsInHeader = async (value: boolean | null) => {
        if (headerPending || goal.countsInHeader === value) return;
        setHeaderPending(true);
        setHeaderError(null);
        try {
            await addWishItem({ ...goal, countsInHeader: value });
        } catch (cause) {
            setHeaderError(cause instanceof Error ? cause.message : "Não foi possível salvar.");
        } finally {
            setHeaderPending(false);
        }
    };
    const progress = goal.value > 0 ? Math.min(100, Math.max(0, (balance / goal.value) * 100)) : 0;

    return (
        <article onContextMenu={onContextMenu} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4">
            <div className="flex items-start gap-2">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <h3 className="min-w-0 grow break-words text-sm text-white">{goal.description}</h3>
                {link ? (
                    <a href={link} target="_blank" rel="noreferrer" aria-label="Abrir link" title="Abrir link" className="rounded-lg p-1 text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white">
                        <ExternalLink size={14} />
                    </a>
                ) : null}
                <button type="button" onClick={onEdit} aria-label="Editar meta" title="Editar meta" className="rounded-lg p-1 text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white">
                    <Pencil size={14} />
                </button>
            </div>

            {compact ? (
                <p className="text-xl font-light tabular-nums text-white">{formatCurrency(goal.value)}</p>
            ) : (
                <>
                    <p className="tabular-nums text-white">
                        <span className="text-xl font-light">{formatCurrency(balance)}</span>
                        <span className="text-sm text-white/45"> de {formatCurrency(goal.value)}</span>
                    </p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta">
                        <div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: color }} />
                    </div>
                </>
            )}

            {goal.targetMonth ? (
                <p className="inline-flex flex-wrap items-center gap-1.5 text-xs text-white/55">
                    <CalendarClock size={13} />
                    {formatGoalMonth(goal.targetMonth)}
                    {feasibility.monthly !== null && feasibility.monthly > 0 ? <span className="text-white/80">{formatCurrency(feasibility.monthly)}/mês</span> : null}
                </p>
            ) : null}

            {!feasibility.fits ? <GoalFeasibilityNotice shortfall={feasibility.shortfall} suggestions={feasibility.suggestions} /> : null}

            {headerError ? (
                <p role="alert" className="text-xs text-red-200">
                    {headerError}
                </p>
            ) : null}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                {compact ? (
                    <span />
                ) : (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/45">
                        Contar no saldo atual
                        <div role="radiogroup" aria-label="Contar no saldo atual" className="inline-flex rounded-lg border border-white/[0.08] bg-black/25 p-0.5">
                            {HEADER_OPTIONS.map((option) => (
                                <button
                                    key={option.label}
                                    type="button"
                                    role="radio"
                                    aria-checked={goal.countsInHeader === option.value}
                                    onClick={() => void setCountsInHeader(option.value)}
                                    disabled={headerPending}
                                    className={`rounded-md px-2 py-0.5 transition-colors disabled:opacity-60 ${goal.countsInHeader === option.value ? "bg-white/10 text-white" : "hover:text-white"}`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                <button type="button" onClick={onComplete} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-500/16">
                    <Check size={13} /> Concluir
                </button>
            </div>
        </article>
    );
}
