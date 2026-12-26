import { motion } from "framer-motion";
import { Target } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import { expectedProgress } from "../../../context/finance/goals/goalPlanning";
import { formatCurrency, getCurrentMonthKey } from "../planning/planningTimelineUtils";
import { formatGoalMonthLong } from "./goalFormat";
import type { GoalView } from "./useGoalsPage";

interface GoalCardProps {
    view: GoalView;
    /** Cor da categoria da meta, a mesma da barra de guardado na página da meta. */
    color: string;
    index: number;
    onOpen: () => void;
    onContextMenu: (event: MouseEvent) => void;
    /** Desejo sem carteira: mostra só o valor, sem progresso guardado. */
    compact?: boolean;
}

/** Cartão pôster: a foto ocupa o card, texto por cima e o progresso como um fio na borda de baixo. Cor só marca status. */
export function GoalCard({ view, color, index, onOpen, onContextMenu, compact = false }: GoalCardProps) {
    const { goal, balance } = view;
    const [imageError, setImageError] = useState(false);
    useEffect(() => setImageError(false), [goal.imageUrl]);
    const showImage = Boolean(goal.imageUrl) && !imageError;
    const progress = goal.value > 0 ? Math.min(100, Math.max(0, (balance / goal.value) * 100)) : 0;
    const expected = compact ? null : expectedProgress(goal, getCurrentMonthKey());
    const meta = [compact ? null : `de ${formatCurrency(goal.value)}`, goal.targetMonth ? formatGoalMonthLong(goal.targetMonth) : null].filter(Boolean).join(" · ");

    return (
        <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
            onClick={onOpen}
            onContextMenu={onContextMenu}
            aria-label={`Abrir meta ${goal.description || "sem nome"}`}
            className="group relative flex h-72 w-full flex-col justify-end overflow-hidden rounded-2xl bg-black text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/30"
        >
            {showImage ? (
                <img src={goal.imageUrl ?? undefined} alt="" loading="lazy" onError={() => setImageError(true)} className="absolute inset-0 h-full w-full object-cover saturate-[.85] transition-transform duration-300 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100 [mask-image:linear-gradient(to_bottom,black_20%,rgb(0_0_0/0.15)_70%,transparent)]" />
            ) : (
                <span aria-hidden className="absolute inset-0 flex items-start justify-end bg-raised p-5 text-white/15 [mask-image:linear-gradient(to_bottom,black_20%,transparent)]">
                    <Target size={56} strokeWidth={1.2} />
                </span>
            )}
            {/* Fio na cor da página por dentro da curva: cobre o pixel suavizado da foto que vazava no arredondado. */}
            <span aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-2xl ring-1 ring-inset ring-canvas" />

            <span className="relative flex flex-col gap-1.5 p-5">
                <span className="truncate text-sm font-medium text-white/75">{goal.description || "Sem nome"}</span>
                <span className="truncate text-[1.75rem] font-semibold leading-none tracking-tight tabular-nums text-white">{formatCurrency(compact ? goal.value : balance)}</span>
                <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-white/55">
                    {compact ? <span>Lista de Desejos</span> : (
                        <span className="font-medium tabular-nums text-white">
                            {Math.round(progress)}%
                        </span>
                    )}
                    {meta ? <span className="truncate tabular-nums">{meta}</span> : null}
                </span>
            </span>

            {compact ? null : (
                <span className="relative mx-5 mb-5 block">
                    <span className="block h-1 overflow-hidden rounded-full bg-white/[0.12]" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta">
                        <span className="block h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: color }} />
                    </span>
                    {/* Marca de onde a meta deveria estar ao fim deste mês. */}
                    {expected !== null && expected > 0 && expected < 1 ? (
                        <span title={`Esperado até o fim do mês: ${Math.round(expected * 100)}%`} className="absolute -top-1 h-3 w-0.5 -translate-x-1/2 rounded-full bg-white/60" style={{ left: `${expected * 100}%` }} />
                    ) : null}
                </span>
            )}
        </motion.button>
    );
}
