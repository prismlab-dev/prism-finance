import { Goal, Plus, UserRound } from "lucide-react";
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { useModal } from "../../context/ModalContext";
import { AddWishItem } from "../modal/AddWishItem";
import { GoalCard } from "./goals/GoalCard";
import { GoalCompleteModal } from "./goals/GoalCompleteModal";
import { goalColor } from "./goals/goalFormat";
import { GoalHistoryList } from "./goals/GoalHistoryList";
import { GoalWalletSection } from "./goals/GoalWalletSection";
import { GoalsToolbar } from "./goals/GoalsToolbar";
import { useGoalsPage, type GoalSort, type GoalView } from "./goals/useGoalsPage";
import { WishlistContextMenu, type WishlistContextMenuState } from "./wishlist/WishlistContextMenu";
import { buildWishlistContextActions, type WishlistContextAction } from "./wishlist/wishlistContextActions";
import { useWishlistContextActionHandler } from "./wishlist/useWishlistContextActionHandler";
import { WishlistItemCard } from "./wishlist/WishlistItemCard";
import { useWishlistTabs } from "./wishlist/useWishlistTabs";

const GRID_CLASS = "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

function SectionTitle({ children }: { children: ReactNode }) {
    return <h2 className="text-sm font-medium text-white/60">{children}</h2>;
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
    const { walletSections, wishes, completed } = useGoalsPage(searchTerm, sort);
    const { openModal } = useModal();
    const isOwn = activeWishlist.owner.isCurrentUser;
    const isEmpty = walletSections.length === 0 && wishes.length === 0 && completed.length === 0;
    const menuGoal = menu ? wishItemById.get(menu.wishItemId) : undefined;
    const ownItemById = useMemo(() => new Map((wishlistTabs.find((tab) => tab.owner.isCurrentUser)?.items ?? []).map((item) => [item.id, item])), [wishlistTabs]);

    const openEdit = (view: GoalView) => openModal(<AddWishItem mode="edit" wishItemId={view.goal.id} />);
    const openComplete = (view: GoalView) => openModal(<GoalCompleteModal view={view} />);
    const openMenu = (event: MouseEvent, view: GoalView) => {
        event.preventDefault();
        setMenu({ wishItemId: view.goal.id, x: event.clientX, y: event.clientY });
    };
    const selectMenuAction = (action: WishlistContextAction) => {
        setMenu(null);
        if (menuGoal) handleContextAction(menuGoal, action);
    };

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

                <section className="flex flex-col gap-6">
                    {isOwn ? (
                        <GoalsToolbar
                            searchTerm={searchTerm}
                            onSearchChange={setSearchTerm}
                            sort={sort}
                            onSortChange={setSort}
                            action={
                                <button
                                    type="button"
                                    onClick={() => openModal(<AddWishItem />)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-500/16"
                                >
                                    <Plus size={14} />
                                    Adicionar
                                </button>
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
                        <>
                            {walletSections.map((section) => (
                                <GoalWalletSection key={section.wallet.id} section={section} itemById={ownItemById} onEdit={openEdit} onComplete={openComplete} onContextMenu={openMenu} />
                            ))}

                            {wishes.length > 0 ? (
                                <section className="flex flex-col gap-3">
                                    {walletSections.length > 0 ? <SectionTitle>Sem carteira</SectionTitle> : null}
                                    <div className={GRID_CLASS}>
                                        {wishes.map((view, index) => {
                                            const item = ownItemById.get(view.goal.id);
                                            return item ? (
                                                <GoalCard key={view.goal.id} view={view} item={item} color={goalColor(index)} compact onEdit={() => openEdit(view)} onComplete={() => openComplete(view)} onContextMenu={(event) => openMenu(event, view)} />
                                            ) : null;
                                        })}
                                    </div>
                                </section>
                            ) : null}

                            {completed.length > 0 ? (
                                <section className="flex flex-col gap-3">
                                    <SectionTitle>Concluídas</SectionTitle>
                                    <GoalHistoryList goals={completed} />
                                </section>
                            ) : null}
                        </>
                    )}
                </section>
            </div>
            <WishlistContextMenu state={menu} actions={menuGoal ? buildWishlistContextActions(menuGoal) : []} onSelect={selectMenuAction} onClose={() => setMenu(null)} />
        </>
    );
}
