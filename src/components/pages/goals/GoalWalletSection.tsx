import { TriangleAlert } from "lucide-react";
import { WalletAvatar } from "../../common/WalletAvatar";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { GoalCard } from "./GoalCard";
import { goalColor } from "./goalFormat";
import type { MouseEvent } from "react";
import type { SharedWishlistSnapshot } from "../../../context/FinanceContext";
import type { GoalView, GoalWalletView } from "./useGoalsPage";

interface GoalWalletSectionProps {
    section: GoalWalletView;
    itemById: Map<string, SharedWishlistSnapshot["items"][number]>;
    onEdit: (view: GoalView) => void;
    onComplete: (view: GoalView) => void;
    onContextMenu: (event: MouseEvent, view: GoalView) => void;
}

/** Carteira com a barra dividida pelas metas e o que sobra livre. */
export function GoalWalletSection({ section, itemById, onEdit, onComplete, onContextMenu }: GoalWalletSectionProps) {
    const { wallet, goals, visibleGoals, free } = section;
    const colorOf = (view: GoalView) => goalColor(goals.indexOf(view));
    const total = Math.max(wallet.balance, goals.reduce((sum, view) => sum + view.reserved, 0), 0.01);

    return (
        <section className="flex flex-col gap-3">
            <header className="flex flex-wrap items-center gap-3">
                <WalletAvatar wallet={wallet} className="h-9 w-9 rounded-xl border border-white/10" iconSize={16} />
                <h2 className="min-w-0 grow truncate text-base text-white">
                    {wallet.name}
                    {wallet.isActive ? null : <span className="ml-2 rounded-full border border-white/[0.1] px-2 py-0.5 text-[11px] text-white/50">inativa</span>}
                </h2>
                <span className="text-lg font-light tabular-nums text-white">{formatCurrency(wallet.balance)}</span>
            </header>

            <div className="flex h-9 w-full gap-0.5 overflow-hidden rounded-xl bg-white/[0.04]" role="img" aria-label={`Divisão de ${wallet.name}: ${goals.map((view) => `${view.goal.description} ${formatCurrency(view.reserved)}`).join(", ")}, livre ${formatCurrency(free)}`}>
                {goals.map((view, index) =>
                    view.reserved > 0 ? (
                        <div
                            key={view.goal.id}
                            title={`${view.goal.description}: ${formatCurrency(view.reserved)}`}
                            className="flex min-w-0 items-center overflow-hidden px-2 text-xs font-medium text-black/75"
                            style={{ width: `${(view.reserved / total) * 100}%`, backgroundColor: goalColor(index) }}
                        >
                            <span className="truncate">{view.goal.description}</span>
                        </div>
                    ) : null,
                )}
                {free > 0 ? (
                    <div
                        className="flex min-w-0 grow items-center justify-end overflow-hidden px-2 text-xs text-white/55"
                        style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0 6px, transparent 6px 12px)" }}
                    >
                        <span className="truncate">livre {formatCurrency(free)}</span>
                    </div>
                ) : null}
            </div>

            {free < 0 ? (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs text-red-100">
                    <TriangleAlert size={14} className="mt-px shrink-0" />
                    As metas somam {formatCurrency(-free)} a mais do que o saldo desta carteira. Ajuste as metas ou guarde mais nela.
                </p>
            ) : null}

            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {visibleGoals.map((view) => {
                    const item = itemById.get(view.goal.id);
                    return item ? (<GoalCard key={view.goal.id} view={view} item={item} color={colorOf(view)} onEdit={() => onEdit(view)} onComplete={() => onComplete(view)} onContextMenu={(event) => onContextMenu(event, view)} />) : null;
                })}
            </div>
        </section>
    );
}
