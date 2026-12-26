import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useFinanceCategories } from "../../../context/FinanceContext";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { formatGoalMonth, goalColor } from "../goals/goalFormat";
import { useGoalsPage, type GoalView } from "../goals/useGoalsPage";

const RING_RADIUS = 36;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const MAX_ROWS = 3;

const progressOf = (view: GoalView) => (view.goal.value > 0 ? Math.min(1, Math.max(0, view.balance / view.goal.value)) : 0);

/** Quando a meta chega: o mês alvo se cabe na sobra; senão, a data que a sobra permite. */
function arrivalLabel(view: GoalView): string | null {
    if (view.feasibility.fits) return view.goal.targetMonth ? `Chega em ${formatGoalMonth(view.goal.targetMonth)}` : null;
    const date = view.feasibility.suggestions.find((suggestion) => suggestion.kind === "date");
    return date ? `No ritmo atual, em ${formatGoalMonth(date.monthKey)}` : "Não cabe na sobra atual";
}

/** Home: a meta mais perto de concluir em destaque, as outras em linhas curtas. */
export function GoalsHomeCard() {
    const { saving, wishes } = useGoalsPage("", "priority");
    const categories = useFinanceCategories();

    // Mesma regra de cor da página de metas: categoria, categoria pai, paleta.
    const goals = useMemo(() => {
        const byId = new Map(categories.map((category) => [category.id, category]));
        return [...saving, ...wishes]
            .map((view, index) => {
                const category = byId.get(view.goal.categoryId);
                const parent = category?.parentId ? byId.get(category.parentId) : undefined;
                return { view, color: category?.color ?? parent?.color ?? goalColor(index), progress: progressOf(view) };
            })
            .sort((a, b) => b.progress - a.progress);
    }, [categories, saving, wishes]);

    const [spotlight, ...rest] = goals;
    const rows = rest.slice(0, MAX_ROWS);
    const hiddenCount = rest.length - rows.length;

    return (
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-lg font-medium text-white">Metas</p>
                <Link to="/metas" className="text-xs text-accent-bright hover:underline">
                    Ver todas
                </Link>
            </div>

            {!spotlight ? (
                <div className="mt-2">
                    <p className="text-sm text-white/55">Nenhuma meta ainda. Crie uma para ver aqui quanto falta e quando chega.</p>
                    <Link to="/metas" className="mt-3 inline-flex rounded-xl border border-white/[0.08] px-3 py-2 text-sm text-white hover:bg-white/[0.04]">
                        Criar meta
                    </Link>
                </div>
            ) : (
                <>
                    <Link to={`/metas/${spotlight.view.goal.id}`} className="-mx-2 mt-3 flex items-center gap-4 rounded-xl px-2 py-2 hover:bg-white/[0.03]">
                        <svg width="84" height="84" viewBox="0 0 84 84" className="shrink-0" role="img" aria-label={`${Math.round(spotlight.progress * 100)}% guardado`}>
                            <circle cx="42" cy="42" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
                            <circle
                                cx="42"
                                cy="42"
                                r={RING_RADIUS}
                                fill="none"
                                stroke={spotlight.color}
                                strokeWidth="8"
                                strokeLinecap="round"
                                strokeDasharray={RING_LENGTH}
                                strokeDashoffset={RING_LENGTH * (1 - spotlight.progress)}
                                transform="rotate(-90 42 42)"
                            />
                            <text x="42" y="47" textAnchor="middle" className="fill-white font-mono text-base tabular-nums">
                                {Math.round(spotlight.progress * 100)}%
                            </text>
                        </svg>
                        <div className="min-w-0">
                            <p className="text-xs text-white/40">{spotlight.progress >= 1 ? "Pronta para concluir" : "Mais perto de concluir"}</p>
                            <p className="mt-0.5 truncate font-medium text-white">{spotlight.view.goal.description}</p>
                            {spotlight.progress < 1 && (
                                <p className="mt-1 text-sm text-white/55">
                                    Faltam <span className="tabular-nums text-white">{formatCurrency(spotlight.view.goal.value - spotlight.view.balance)}</span>
                                </p>
                            )}
                            {arrivalLabel(spotlight.view) && <p className="text-sm text-white/55">{arrivalLabel(spotlight.view)}</p>}
                        </div>
                    </Link>

                    {rows.length > 0 && (
                        <ul className="-mx-2 mt-3 border-t border-white/[0.08] pt-2">
                            {rows.map(({ view, color, progress }) => (
                                <li key={view.goal.id}>
                                    <Link to={`/metas/${view.goal.id}`} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm hover:bg-white/[0.04]">
                                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                        <span className="min-w-0 flex-1 truncate text-neutral-200">{view.goal.description}</span>
                                        <span className="shrink-0 tabular-nums text-white/55">{Math.round(progress * 100)}%</span>
                                    </Link>
                                </li>
                            ))}
                            {hiddenCount > 0 && <li className="px-2 pt-1 text-xs text-white/40">+{hiddenCount} {hiddenCount === 1 ? "meta" : "metas"}</li>}
                        </ul>
                    )}
                </>
            )}
        </section>
    );
}
