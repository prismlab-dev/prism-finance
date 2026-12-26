import { ArrowRight, ExternalLink, Flag } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  useFinanceActions,
  useFinanceCategories,
  useFinanceWallets,
} from "../../../context/FinanceContext";
import { WISH_ITEM_PRIORITY_OPTIONS } from "../../../lib/wishlistPriority";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";
import { WalletAvatar } from "../../common/WalletAvatar";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { goalStartMonth } from "../../../context/finance/goals/goalPlanning";
import { formatGoalMonth } from "./goalFormat";
import type { GoalView } from "./useGoalsPage";

const HEADER_OPTIONS = [
  { value: "default", label: "Padrão" },
  { value: "yes", label: "Sim" },
  { value: "no", label: "Não" },
] as const;
type HeaderOption = (typeof HEADER_OPTIONS)[number]["value"];
const toHeaderOption = (value: boolean | null): HeaderOption =>
  value === null ? "default" : value ? "yes" : "no";
const fromHeaderOption = (value: HeaderOption): boolean | null =>
  value === "default" ? null : value === "yes";

function linkHost(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/[0.05] py-3 text-sm">
      <dt className="shrink-0 text-xs text-white/45">{label}</dt>
      <dd className="min-w-0 truncate text-right text-white">{children}</dd>
    </div>
  );
}

interface GoalDetailsAsideProps {
  view: GoalView;
  color: string;
}

/** Lateral da página da meta: foto, link do produto e os dados cadastrados. */
export function GoalDetailsAside({ view, color }: GoalDetailsAsideProps) {
  const { goal } = view;
  const { addWishItem } = useFinanceActions();
  const categories = useFinanceCategories();
  const wallets = useFinanceWallets();
  const held = view.wallets.filter((item) => item.balance > 0);
  const [imageError, setImageError] = useState(false);
  const [headerPending, setHeaderPending] = useState(false);
  const [headerError, setHeaderError] = useState<string | null>(null);
  useEffect(() => setImageError(false), [goal.imageUrl]);
  const category = categories.find((item) => item.id === goal.categoryId);
  const priority = WISH_ITEM_PRIORITY_OPTIONS.find(
    (option) => option.value === goal.priority,
  );
  const CategoryIcon = getCategoryIconComponent(category?.icon, category?.type);
  const showImage = Boolean(goal.imageUrl) && !imageError;

  const setCountsInHeader = async (option: HeaderOption) => {
    const value = fromHeaderOption(option);
    if (headerPending || goal.countsInHeader === value) return;
    setHeaderPending(true);
    setHeaderError(null);
    try {
      await addWishItem({ ...goal, countsInHeader: value });
    } catch (cause) {
      setHeaderError(
        cause instanceof Error ? cause.message : "Não foi possível salvar.",
      );
    } finally {
      setHeaderPending(false);
    }
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-white/[0.08] bg-surface p-3">
      {showImage ? (
        <img
          src={goal.imageUrl ?? undefined}
          alt=""
          onError={() => setImageError(true)}
          className="aspect-[4/3] w-full rounded-xl object-cover"
        />
      ) : (
        <div
          aria-hidden
          className="aspect-[4/3] w-full rounded-xl"
          style={{
            background: `linear-gradient(135deg, ${color}40, ${color}0d 70%)`,
          }}
        />
      )}
      <div className="flex flex-col px-2 pb-1 pt-4">
        {goal.link ? (
          <a
            href={goal.link}
            target="_blank"
            rel="noreferrer"
            className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-sm text-white transition-colors hover:bg-white/[0.04]"
          >
            <span className="flex min-w-0 flex-col">
              <span>Ver produto</span>
              <span className="truncate text-[11px] text-white/35">{linkHost(goal.link)}</span>
            </span>
            <ExternalLink size={14} className="shrink-0 text-white/45" />
          </a>
        ) : null}
        <dl>
          <Row label="Período">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              {formatGoalMonth(goalStartMonth(goal))}
              <ArrowRight size={13} className="shrink-0 text-white/40" aria-label="até" />
              {goal.targetMonth ? formatGoalMonth(goal.targetMonth) : "Sem prazo"}
            </span>
          </Row>
          <Row label="Prioridade">
            {priority ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs"
                style={{
                  color: priority.color,
                  backgroundColor: `${priority.color}26`,
                }}
              >
                <Flag size={12} /> {priority.label}
              </span>
            ) : (
              "—"
            )}
          </Row>
          <Row label="Categoria">
            {category ? (
              <span className="inline-flex max-w-full items-center gap-2">
                <CategoryIcon size={14} className="shrink-0" style={{ color: category.color ?? undefined }} aria-hidden />
                <span className="truncate">{category.name}</span>
              </span>
            ) : (
              "—"
            )}
          </Row>
        </dl>
        <div className="flex flex-col gap-2 border-t border-white/[0.05] py-3">
          <p className="text-xs text-white/45">Guardado em</p>
          {held.length === 0 ? (
            <p className="text-sm text-white/55">Nenhuma carteira ainda</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {held.map((item) => {
                const wallet = wallets.find((entry) => entry.id === item.walletId);
                return (
                  <li key={item.walletId} className="flex items-center gap-2 text-sm">
                    {wallet ? <WalletAvatar wallet={wallet} className="h-5 w-5 rounded-md" iconSize={12} /> : null}
                    <span className="min-w-0 flex-1 truncate text-white">{wallet?.name ?? "Carteira excluída"}</span>
                    <span className="shrink-0 tabular-nums text-white">{formatCurrency(item.balance)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex flex-col gap-2 border-t border-white/[0.05] pt-3">
          <p className="text-xs text-white/45">Contar no saldo atual do topo</p>
          <SegmentedControl
            variant="compact"
            ariaLabel="Contar no saldo atual"
            options={HEADER_OPTIONS}
            value={toHeaderOption(goal.countsInHeader)}
            onChange={(option) => void setCountsInHeader(option)}
            disabled={headerPending}
            className="flex w-full [&>*]:flex-1"
          />
          {headerError ? (
            <p role="alert" className="text-xs text-red-200">
              {headerError}
            </p>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
