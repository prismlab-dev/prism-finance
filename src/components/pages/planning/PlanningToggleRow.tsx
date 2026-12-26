import type { MouseEvent } from "react";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";
import { PlanningAmount } from "./PlanningAmount";
import type { PlanningBoardRow, PlanningRowBadge } from "./planningBoard";
import { PlanningRing } from "./PlanningRing";
import {
    getPlanningRowAmountClassName,
    getPlanningRowHoverClassName,
    getPlanningRowIconClassName,
    getPlanningRowMarkerClassName,
    getPlanningRowStateClassName,
    PLANNING_ROW_BASE_CLASS_NAME,
} from "./planningRowStyles";

interface PlanningToggleRowProps {
    row: Omit<PlanningBoardRow, "key" | "target">;
    onToggle: () => void;
    onContextMenu?: (event: MouseEvent) => void;
}

function tint(color: string) {
    return { color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` };
}

function RowBadge({ badge, active }: { badge: PlanningRowBadge; active: boolean }) {
    const Icon = getCategoryIconComponent(badge.iconName, "expense");

    return (
        <span
            className={`absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface px-1 text-[10px] font-bold leading-none tabular-nums text-canvas ${active ? "bg-red-300" : "bg-white/40"}`}
            style={active && badge.color ? { backgroundColor: badge.color } : undefined}
            title={badge.title}
        >
            {badge.count ?? <Icon size={9} strokeWidth={2.6} aria-hidden />}
            <span className="sr-only">{badge.count === undefined ? badge.title : " despesas no orçamento"}</span>
        </span>
    );
}

/** A linha inteira é o botão: ponto cheio conta no saldo; ponto vazio e riscado, não. */
export function PlanningToggleRow({ row, onToggle, onContextMenu }: PlanningToggleRowProps) {
    const { active, canToggle, tone, color, badge, ring, miniCard } = row;
    const Icon = row.icon ?? getCategoryIconComponent(row.iconName, tone === "income" || tone === "expense" ? tone : undefined);
    const tinted = active && color ? tint(color) : undefined;
    const simulationClassName = tone === "simulation" && active ? "border border-dashed border-accent/40 bg-accent/[0.08]" : "border border-transparent";

    return (
        <button
            type="button"
            onClick={canToggle ? onToggle : undefined}
            onContextMenu={onContextMenu}
            className={`${PLANNING_ROW_BASE_CLASS_NAME} ${row.muted ? "text-white/55" : getPlanningRowStateClassName(active)} ${canToggle ? getPlanningRowHoverClassName(active) : "cursor-default"} ${simulationClassName}`}
            title={canToggle ? (active ? "Ignorar" : "Ativar") : undefined}
            aria-pressed={canToggle ? active : undefined}
        >
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
                {miniCard ? (
                    <span className={`relative h-[22px] w-8 shrink-0 rounded-[5px] ${active ? "bg-violet-300/80" : "bg-white/10"}`} aria-hidden>
                        <span className="absolute left-[5px] top-[5px] h-1.5 w-2 rounded-sm bg-canvas/50" />
                    </span>
                ) : (
                    <span className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${ring ? "m-1" : ""} ${getPlanningRowIconClassName(tone, active)}`} style={tinted}>
                        {ring ? <PlanningRing ring={ring} active={active} /> : null}
                        <Icon size={14} />
                        {badge ? <RowBadge badge={badge} active={active} /> : null}
                    </span>
                )}
                <span className="min-w-0 flex-1">
                    <span className={`block text-[13px] [overflow-wrap:anywhere] ${active ? "font-medium" : ""}`}>{row.label}</span>
                    {row.meta ? <span className="block text-[11px] text-white/40">{row.meta}</span> : null}
                    {row.detail ? <span className="block text-[11px] text-white/40">{row.detail}</span> : null}
                    {row.budgetUse ? (
                        row.budgetUse.spent > row.budgetUse.cap ? (
                            <span className={`block text-[11px] ${active ? "text-red-300" : "text-white/40"}`}>
                                passou <PlanningAmount value={row.budgetUse.spent - row.budgetUse.cap} /> do teto
                            </span>
                        ) : (
                            <span className="block text-[11px] text-white/40">
                                faltam <PlanningAmount value={row.budgetUse.cap - row.budgetUse.spent} /> para o teto
                            </span>
                        )
                    ) : null}
                </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
                <PlanningAmount
                    value={row.amount}
                    signed={row.isCredit || row.signed}
                    className={`text-[13px] font-medium ${getPlanningRowAmountClassName(tone, active, row.muted ? "text-white/55" : row.signed ? (row.amount < 0 ? "text-red-400" : "text-emerald-300") : row.isCredit && row.amount < 0 ? "text-red-200" : undefined)}`}
                />
                <span
                    className={`h-2 w-2 shrink-0 rounded-full border ${canToggle ? getPlanningRowMarkerClassName(active) : "border-transparent"}`}
                    aria-hidden
                />
            </span>
        </button>
    );
}
