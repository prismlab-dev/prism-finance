import {
  ArrowLeft,
  Coins,
  Undo2,
  Pencil,
  Plus,
} from "lucide-react";
import { useMemo } from "react";
import { useFinanceWallets } from "../../../context/FinanceContext";
import { WalletAvatar } from "../../common/WalletAvatar";
import { EmptyState } from "../../ui/EmptyState";
import { Button } from "../../ui/Button";
import { IconButton } from "../../ui/IconButton";
import { PlanningReportsPanel } from "../planning/PlanningReportsPanel";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { formatMonthLabel } from "../statement/statementPageShared";
import { GoalDetailsAside } from "./GoalDetailsAside";
import { GoalFeasibilityNotice } from "./GoalFeasibilityNotice";
import { formatGoalMonth } from "./goalFormat";
import { buildGoalMovements } from "./goalMovements";
import type { GoalView } from "./useGoalsPage";

function Fact({
  label,
  value,
  className = "text-white",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="min-w-0 border-l-2 border-white/15 pl-3">
      <dt className="truncate text-xs text-white/45">{label}</dt>
      <dd
        className={`mt-0.5 truncate text-base font-medium tabular-nums sm:text-lg ${className}`}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

interface GoalDetailViewProps {
  view: GoalView;
  color: string;
  onBack: () => void;
  onEdit: () => void;
  onComplete: () => void;
  onSave: () => void;
  onWithdraw: () => void;
}

/** Página de uma meta, no molde da subpágina de orçamento: números, faixa, aviso de sobra e movimentações. */
export function GoalDetailView({
  view,
  color,
  onBack,
  onEdit,
  onComplete,
  onSave,
  onWithdraw,
}: GoalDetailViewProps) {
  const wallets = useFinanceWallets();
  const { goal, balance, feasibility } = view;
  const months = useMemo(() => buildGoalMovements(goal), [goal]);
  const walletName = (id: string) => wallets.find((item) => item.id === id)?.name ?? "Carteira excluída";
  const missing = Math.max(0, goal.value - balance);
  const savedPercent =
    goal.value > 0 ? Math.min(100, (balance / goal.value) * 100) : 0;

  return (
    <div className="flex min-h-full flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <IconButton
            variant="ghost"
            size="lg"
            type="button"
            onClick={onBack}
            aria-label="Voltar para metas"
          >
            <ArrowLeft size={18} />
          </IconButton>
          <h1 className="min-w-0 truncate pl-1 text-xl font-semibold tracking-tight text-white">
            {goal.description || "Sem nome"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onEdit}>
            <Pencil size={14} /> Editar
          </Button>
          <Button variant="secondary" onClick={onComplete}>
            Concluir meta
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="px-1 pt-1">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4 lg:gap-x-6">
              <Fact label="Guardado" value={formatCurrency(balance)} />
              <Fact
                label="Falta"
                value={formatCurrency(missing)}
                className={missing > 0 ? "text-white" : "text-emerald-300"}
              />
              <Fact
                label={
                  goal.targetMonth
                    ? `Por mês até ${formatGoalMonth(goal.targetMonth)}`
                    : "Por mês"
                }
                value={
                  feasibility.monthly !== null && feasibility.monthly > 0
                    ? formatCurrency(feasibility.monthly)
                    : "—"
                }
                className={feasibility.fits ? "text-white" : "text-amber-200"}
              />
              <Fact label="Alvo" value={formatCurrency(goal.value)} />
            </dl>

            {goal.value > 0 ? (
              <div
                className="mt-6 flex h-12 gap-[3px] overflow-hidden rounded-xl bg-white/[0.04]"
                role="img"
                aria-label={`Guardado ${formatCurrency(balance)} de ${formatCurrency(goal.value)}`}
              >
                {balance > 0 ? (
                  <span
                    className="h-full min-w-[3px] rounded-l-xl"
                    style={{
                      width: `${savedPercent}%`,
                      backgroundColor: color,
                    }}
                    title={`Guardado: ${formatCurrency(balance)}`}
                  />
                ) : null}
                {missing > 0 ? (
                  <span
                    className="flex h-full min-w-0 flex-1 items-end justify-end overflow-hidden rounded-r-xl px-2.5 pb-2"
                    style={{
                      background:
                        "repeating-linear-gradient(135deg, color-mix(in oklab, var(--color-white) 7%, transparent) 0 6px, color-mix(in oklab, var(--color-white) 3%, transparent) 6px 12px)",
                    }}
                  >
                    <span className="truncate text-xs font-medium text-white/60">
                      Falta {formatCurrency(missing)}
                    </span>
                  </span>
                ) : null}
              </div>
            ) : null}

            {!feasibility.fits ? (
              <div className="mt-4">
                <GoalFeasibilityNotice
                  shortfall={feasibility.shortfall}
                  suggestions={feasibility.suggestions}
                />
              </div>
            ) : null}
          </section>

          <PlanningReportsPanel title="Movimentações">
            {months.length === 0 ? (
              <EmptyState variant="soft" size="lg">
                Nada guardado ainda. Use Adicionar para reservar dinheiro de uma
                carteira para esta meta.
              </EmptyState>
            ) : (
              <div className="flex flex-col gap-5">
                {months.map((month, index) => (
                  <section key={month.monthKey} className="flex flex-col gap-1">
                    <header
                      className="flex items-center justify-between gap-4 rounded-xl px-4 py-3"
                      style={{
                        background:
                          index === 0
                            ? `linear-gradient(100deg, ${color}2e, ${color}0a 70%)`
                            : "color-mix(in oklab, var(--color-white) 3%, transparent)",
                      }}
                    >
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-white">
                          {formatMonthLabel(month.monthKey)}
                        </h3>
                        <p className="mt-0.5 text-xs text-white/50">
                          {month.movements.length}{" "}
                          {month.movements.length === 1
                            ? "movimentação"
                            : "movimentações"}
                        </p>
                      </div>
                      <p
                        className={`shrink-0 text-xl font-semibold tracking-tight tabular-nums ${month.total < 0 ? "text-rose-300" : "text-white"}`}
                      >
                        {month.total < 0 ? "− " : "+ "}
                        {formatCurrency(Math.abs(month.total))}
                      </p>
                    </header>
                    <ul className="flex flex-col divide-y divide-white/[0.05]">
                      {month.movements.map((movement) => {
                        const isIn = movement.amount >= 0;
                        const wallet = wallets.find((item) => item.id === movement.walletId);
                        return (
                          <li
                            key={movement.id}
                            className="flex items-center gap-3 px-1 py-3 text-sm"
                          >
                            <span className="relative shrink-0">
                              {wallet ? (
                                <WalletAvatar wallet={wallet} className="h-8 w-8 rounded-[10px]" iconSize={15} />
                              ) : (
                                <span className="inline-flex h-8 w-8 rounded-[10px] bg-white/[0.06]" />
                              )}
                              <span
                                aria-hidden
                                className={`absolute -bottom-1 -right-1 inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] ring-2 ring-[var(--color-surface)] ${isIn ? "bg-[color-mix(in_oklab,var(--color-emerald-400)_18%,var(--color-surface))] text-emerald-300" : "bg-[color-mix(in_oklab,var(--color-rose-400)_18%,var(--color-surface))] text-rose-300"}`}
                              >
                                {isIn ? (
                                  <Coins size={11} strokeWidth={2.5} />
                                ) : (
                                  <Undo2 size={11} strokeWidth={2.5} />
                                )}
                              </span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-white">
                                {movement.note ||
                                  `${isIn ? "Adicionado de" : "Devolvido para"} ${walletName(movement.walletId)}`}
                              </span>
                              <span className="block text-xs tabular-nums text-white/45">
                                {movement.date
                                  .split("-")
                                  .reverse()
                                  .slice(0, 2)
                                  .join("/")}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 tabular-nums ${isIn ? "text-emerald-300" : "text-rose-300"}`}
                            >
                              {isIn ? "+ " : "− "}
                              {formatCurrency(Math.abs(movement.amount))}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </PlanningReportsPanel>
        </div>
        <div className="flex flex-col gap-3 lg:sticky lg:top-4">
          <GoalDetailsAside view={view} color={color} />
          <div className="flex gap-2">
            {view.reserved > 0 ? (
              <IconButton variant="outline" size="lg" shape="square" onClick={onWithdraw} aria-label="Tirar da meta" title="Tirar da meta">
                <Undo2 size={15} />
              </IconButton>
            ) : null}
            <Button variant="success" onClick={onSave} className="flex-1">
              <Plus size={14} /> Adicionar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
