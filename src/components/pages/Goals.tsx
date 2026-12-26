import { Goal, TriangleAlert, UserRound } from "lucide-react";
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useModal } from "../../context/ModalContext";
import { useFinanceCategories } from "../../context/finance/hooks";
import { AddWishItem } from "../modal/AddWishItem";
import { Button } from "../ui/Button";
import { GoalCard } from "./goals/GoalCard";
import { GoalCompleteModal } from "./goals/GoalCompleteModal";
import { GoalDetailView } from "./goals/GoalDetailView";
import { goalColor } from "./goals/goalFormat";
import { GoalHistoryList } from "./goals/GoalHistoryList";
import { GoalMoneyModal } from "./goals/GoalMoneyModal";
import { GoalWalletsPanel } from "./goals/GoalWalletsPanel";
import { GoalsOverviewPanel } from "./goals/GoalsOverviewPanel";
import { GoalsToolbar } from "./goals/GoalsToolbar";
import { formatCurrency, getCurrentMonthKey } from "./planning/planningTimelineUtils";
import { useGoalsPage, type GoalSort, type GoalView } from "./goals/useGoalsPage";
import { WishlistContextMenu, type WishlistContextMenuState } from "./wishlist/WishlistContextMenu";
import { buildWishlistContextActions, type WishlistContextAction } from "./wishlist/wishlistContextActions";
import { useWishlistContextActionHandler } from "./wishlist/useWishlistContextActionHandler";
import { WishlistItemCard } from "./wishlist/WishlistItemCard";
import { useWishlistTabs } from "./wishlist/useWishlistTabs";

const GRID_CLASS = "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

function SectionTitle({ children, count }: { children: ReactNode; count: number }) {
    return (
        <h2 className="flex items-center gap-2 text-sm font-medium text-white">
            {children}
            <span className="rounded-full border border-white/[0.08] bg-white/[0.06] px-2 py-px text-[11px] font-medium tabular-nums text-white/55">{count}</span>
        </h2>
    );
}

function EmptyState({ children }: { children: ReactNode }) {
    return (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02] px-6 py-14 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-white/70">
                <Goal size={22} />
            </span>
            <p className="text-base font-medium text-white">{children}</p>
        </div>
    );
}

export function GoalsPage() {
    const { wishlistTabs, activeWishlist, setActiveOwnerUid, wishItemById } = useWishlistTabs();
    const [searchTerm, setSearchTerm] = useState("");
    const [sort, setSort] = useState<GoalSort>("price");
    const [menu, setMenu] = useState<WishlistContextMenuState | null>(null);
    const handleContextAction = useWishlistContextActionHandler();
    const { walletSections, saving, wishes, completed, surplus, totalMonthly } = useGoalsPage(searchTerm, sort);
    const { openModal } = useModal();
    const navigate = useNavigate();
    const location = useLocation();
    const { goalId } = useParams<{ goalId?: string }>();
    const listPath = location.pathname.startsWith("/goals") ? "/goals" : "/metas";
    const categories = useFinanceCategories();
    // Cor da meta = cor da categoria (ou da categoria pai); a paleta só cobre categoria sem cor.
    const coloredGoals = useMemo(() => {
        const byId = new Map(categories.map((category) => [category.id, category]));
        return [...saving, ...wishes].map((view, index) => {
            const category = byId.get(view.goal.categoryId);
            const parent = category?.parentId ? byId.get(category.parentId) : undefined;
            return { view, color: category?.color ?? parent?.color ?? goalColor(index) };
        });
    }, [categories, saving, wishes]);
    const colorById = useMemo(() => new Map(coloredGoals.map(({ view, color }) => [view.goal.id, color])), [coloredGoals]);
    // Em andamento = tem prazo e ele ainda não passou; sem prazo ou vencida vai para a Lista de Desejos.
    const currentMonthKey = getCurrentMonthKey();
    const savingGoals = coloredGoals.filter(({ view }) => view.goal.targetMonth != null && view.goal.targetMonth >= currentMonthKey);
    const visibleIds = new Set([...walletSections.flatMap((section) => section.visibleGoals), ...wishes].map((view) => view.goal.id));
    const overdrawn = walletSections.filter((section) => section.free < 0);
    const isOwn = activeWishlist.owner.isCurrentUser;
    const isEmpty = walletSections.length === 0 && wishes.length === 0 && completed.length === 0;
    const menuGoal = menu ? wishItemById.get(menu.wishItemId) : undefined;

    const openEdit = (view: GoalView) => openModal(<AddWishItem mode="edit" wishItemId={view.goal.id} />);
    const openGoal = (id: string) => navigate(`${listPath}/${id}`);
    const openMoney = (view: GoalView, direction: "save" | "withdraw") => openModal(<GoalMoneyModal view={view} direction={direction} />);
    const openComplete = (view: GoalView) => openModal(<GoalCompleteModal view={view} />);
    const openMenu = (event: MouseEvent, view: GoalView) => {
        event.preventDefault();
        setMenu({ wishItemId: view.goal.id, x: event.clientX, y: event.clientY });
    };
    const selectMenuAction = (action: WishlistContextAction) => {
        setMenu(null);
        if (menuGoal) handleContextAction(menuGoal, action);
    };

    if (goalId) {
        const entry = coloredGoals.find(({ view }) => view.goal.id === goalId);
        if (!entry) {
            return (
                <div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
                    <p className="text-sm text-white/55">Esta meta não existe mais ou já foi concluída.</p>
                    <Button variant="secondary" onClick={() => navigate(listPath)}>
                        Voltar para metas
                    </Button>
                </div>
            );
        }
        return (
            <GoalDetailView
                view={entry.view}
                color={entry.color}
                onBack={() => navigate(listPath)}
                onEdit={() => openEdit(entry.view)}
                onComplete={() => openComplete(entry.view)}
                onSave={() => openMoney(entry.view, "save")}
                onWithdraw={() => openMoney(entry.view, "withdraw")}
            />
        );
    }

    return (
        <>
            <div className="flex min-h-[calc(100vh-8rem)] w-full flex-col">
                {wishlistTabs.length > 1 ? (
                    <header className="mb-3 flex flex-wrap items-end justify-between gap-2 text-left">
                        <div className="flex flex-wrap gap-2">
                            {[...wishlistTabs]
                                .sort((a, b) => Number(b.owner.isCurrentUser) - Number(a.owner.isCurrentUser))
                                .map((tab) => {
                                    const isActive = tab.owner.uid === activeWishlist.owner.uid;
                                    const iconContainerClass = isActive
                                        ? "border-neutral-300/45 bg-neutral-500/18 text-neutral-100"
                                        : "border-neutral-400/20 bg-neutral-500/10 text-neutral-300/85 group-hover:border-neutral-300/35 group-hover:bg-neutral-500/16 group-hover:text-neutral-200";

                                    return (
                                        <button
                                            key={tab.owner.uid}
                                            type="button"
                                            onClick={() => setActiveOwnerUid(tab.owner.uid)}
                                            className={`group inline-flex items-center gap-2 rounded-xl border py-2 pl-2 pr-3 text-left text-sm transition-all duration-200 ${
                                                isActive ? "border-neutral-300/30 bg-neutral-500/14 text-neutral-50" : "border-white/[0.08] bg-white/[0.03] text-white/65 hover:text-white"
                                            }`}
                                        >
                                            <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${iconContainerClass}`}>
                                                {tab.owner.isCurrentUser ? <Goal size={18} strokeWidth={2.2} /> : <UserRound size={18} strokeWidth={2.2} />}
                                            </span>
                                            {tab.owner.isCurrentUser ? "Metas" : tab.owner.name}
                                        </button>
                                    );
                                })}
                        </div>
                    </header>
                ) : null}

                <section className="flex flex-col">
                    {isOwn ? (
                        <GoalsToolbar
                            searchTerm={searchTerm}
                            onSearchChange={setSearchTerm}
                            sort={sort}
                            onSortChange={setSort}
                            action={
                                <Button variant="primary" onClick={() => openModal(<AddWishItem />)} className="px-5">
                                    <Goal size={14} strokeWidth={2.25} />
                                    Nova meta
                                </Button>
                            }
                        />
                    ) : null}

                    {!isOwn ? (
                        activeWishlist.items.length === 0 ? (
                            <EmptyState>{activeWishlist.owner.name} ainda não criou metas.</EmptyState>
                        ) : (
                            <div className="flex flex-col gap-3">
                            <p className="text-xs text-white/50">Metas compartilhadas por {activeWishlist.owner.name} · somente leitura. Carteira, saldo e valores pagos não são compartilhados.</p>
                            <div className={GRID_CLASS}>
                                {activeWishlist.items.map((item) => (
                                    <WishlistItemCard key={item.id} item={item} isEditable={false} projectionMonth={null} onEdit={() => undefined} onContextMenu={() => undefined} onOpenProjectionMonth={() => undefined} />
                                ))}
                            </div>
                            </div>
                        )
                    ) : isEmpty ? (
                        <EmptyState>{searchTerm.trim() ? "Nenhuma meta encontrada para essa busca." : "Nenhuma meta salva ainda"}</EmptyState>
                    ) : (
                        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                            <div className="flex w-full flex-col gap-3 lg:sticky lg:top-4 lg:w-[24%] lg:min-w-72 lg:shrink-0">
                                <GoalsOverviewPanel goals={savingGoals} surplus={surplus} totalMonthly={totalMonthly} free={walletSections.reduce((sum, section) => sum + Math.max(0, section.free), 0)} onOpen={openGoal} />
                                <GoalWalletsPanel sections={walletSections} colorById={colorById} />
                                {overdrawn.map((section) => (
                                    <p key={section.wallet.id} role="alert" className="flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs text-red-100">
                                        <TriangleAlert size={14} className="mt-px shrink-0" />
                                        As metas de {section.wallet.name} somam {formatCurrency(-section.free)} a mais do que o saldo dela. Retire de uma meta ou guarde mais nela.
                                    </p>
                                ))}
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-6">
                                {[
                                    { key: "saving", title: "Em andamento", items: savingGoals, compact: false },
                                    { key: "wishes", title: "Lista de Desejos", items: coloredGoals.filter(({ view }) => !savingGoals.some((item) => item.view === view)), compact: true },
                                ].map((group) => {
                                    const items = group.items.filter(({ view }) => visibleIds.has(view.goal.id));
                                    return items.length > 0 ? (
                                        <section key={group.key} className="flex flex-col gap-3">
                                            <SectionTitle count={items.length}>{group.title}</SectionTitle>
                                            <div className={GRID_CLASS}>
                                                {items.map(({ view, color }, index) => (
                                                    <GoalCard key={view.goal.id} view={view} color={color} index={index} compact={group.compact && view.reserved <= 0} onOpen={() => openGoal(view.goal.id)} onContextMenu={(event) => openMenu(event, view)} />
                                                ))}
                                            </div>
                                        </section>
                                    ) : null;
                                })}

                                {completed.length > 0 ? (
                                    <section className="flex flex-col gap-3">
                                        <SectionTitle count={completed.length}>Concluídas</SectionTitle>
                                        <GoalHistoryList goals={completed} />
                                    </section>
                                ) : null}
                            </div>
                        </div>
                    )}
                </section>
            </div>
            <WishlistContextMenu state={menu} actions={menuGoal ? buildWishlistContextActions(menuGoal) : []} onSelect={selectMenuAction} onClose={() => setMenu(null)} />
        </>
    );
}
