import { CalendarClock, Check } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { SharedWishlistSnapshot } from "../../../context/FinanceContext";
import { useFinanceActions } from "../../../context/FinanceContext";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { WishlistItemCard } from "../wishlist/WishlistItemCard";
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
    item: SharedWishlistSnapshot["items"][number];
    color: string;
    onEdit: () => void;
    onComplete: () => void;
    onContextMenu: (event: MouseEvent) => void;
    /** Desejos sem carteira: sem progresso guardado nem interruptor do saldo. */
    compact?: boolean;
}

/** Card da antiga lista de desejos com o progresso da meta embaixo do valor. */
export function GoalCard({ view, item, color, onEdit, onComplete, onContextMenu, compact = false }: GoalCardProps) {
    const { addWishItem } = useFinanceActions();
    const navigate = useNavigate();
    const { goal, balance, feasibility } = view;
    const [headerPending, setHeaderPending] = useState(false);
    const [headerError, setHeaderError] = useState<string | null>(null);
    const progress = goal.value > 0 ? Math.min(100, Math.max(0, (balance / goal.value) * 100)) : 0;
    const projectionMonth = goal.targetMonth ? { monthKey: goal.targetMonth, label: formatGoalMonth(goal.targetMonth) } : null;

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

    return (
        <WishlistItemCard
            item={item}
            isEditable
            projectionMonth={projectionMonth}
            onEdit={onEdit}
            onContextMenu={onContextMenu}
            onOpenProjectionMonth={(event, monthKey) => {
                event.stopPropagation();
                navigate(`/planning?month=${encodeURIComponent(monthKey)}&panel=projections`);
            }}
        >
            {compact ? null : (
                <div className="flex flex-col gap-1.5">
                    <p className="text-xs tabular-nums text-white/55">
                        <span className="text-white">{formatCurrency(balance)}</span> guardados
                    </p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta">
                        <div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: color }} />
                    </div>
                </div>
            )}

            {feasibility.monthly !== null && feasibility.monthly > 0 ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-white/55">
                    <CalendarClock size={13} />
                    <span className="tabular-nums text-white/80">{formatCurrency(feasibility.monthly)}/mês</span>
                </p>
            ) : null}

            {!feasibility.fits ? <GoalFeasibilityNotice shortfall={feasibility.shortfall} suggestions={feasibility.suggestions} /> : null}

            {headerError ? (
                <p role="alert" className="text-xs text-red-200">
                    {headerError}
                </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
                {compact ? (
                    <span />
                ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-white/45">
                    Saldo atual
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
        </WishlistItemCard>
    );
}
