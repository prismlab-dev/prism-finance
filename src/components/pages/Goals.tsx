import { Goal, Plus, UserRound } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";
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

function SectionTitle({ children }: { children: ReactNode }) {
    return <h2 className="text-sm font-medium text-white/60">{children}</h2>;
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
        <div className="flex min-h-[calc(100vh-8rem)] w-full flex-col gap-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                    {wishlistTabs.length > 1 ? (
                        wishlistTabs.map((tab) => {
                            const isActive = tab.owner.uid === activeWishlist.owner.uid;
                            return (
                                <button
                                    key={tab.owner.uid}
                                    type="button"
                                    onClick={() => setActiveOwnerUid(tab.owner.uid)}
                                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors ${isActive ? "border-neutral-300/30 bg-neutral-500/14 text-neutral-50" : "border-white/[0.08] bg-white/[0.03] text-white/65 hover:text-white"}`}
                                >
                                    {tab.owner.isCurrentUser ? <Goal size={16} /> : <UserRound size={16} />}
                                    {tab.owner.isCurrentUser ? "Minhas metas" : tab.owner.name}
                                </button>
                            );
                        })
                    ) : (
                        <h1 className="inline-flex items-center gap-2 text-lg text-white">
                            <Goal size={20} /> Metas
                        </h1>
                    )}
                </div>
                {isOwn ? (
                    <button
                        type="button"
                        onClick={() => openModal(<AddWishItem />)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-500/16"
                    >
                        <Plus size={14} /> Nova meta
                    </button>
                ) : null}
            </header>

            {isOwn ? <GoalsToolbar searchTerm={searchTerm} onSearchChange={setSearchTerm} sort={sort} onSortChange={setSort} /> : null}

            {!isOwn ? (
                <section className="flex flex-col gap-3">
                    <p className="text-xs text-white/50">Metas compartilhadas por {activeWishlist.owner.name} · somente leitura. Carteira, saldo e valores pagos não são compartilhados.</p>
                    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                        {activeWishlist.items.length === 0 ? <p className="text-sm text-white/50">{activeWishlist.owner.name} ainda não criou metas.</p> : null}
                        {activeWishlist.items.map((item) => (
                            <WishlistItemCard key={item.id} item={item} isEditable={false} projectionMonth={null} onEdit={() => undefined} onContextMenu={() => undefined} onOpenProjectionMonth={() => undefined} />
                        ))}
                    </div>
                </section>
            ) : isEmpty && searchTerm.trim() ? (
                <p className="py-10 text-center text-sm text-white/50">Nenhuma meta encontrada para essa busca.</p>
            ) : isEmpty ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02] px-6 py-14 text-center">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-white/70">
                        <Goal size={22} />
                    </span>
                    <p className="text-base text-white">Nenhuma meta ainda</p>
                    <p className="max-w-sm text-sm text-white/50">Crie uma meta, escolha a carteira onde vai guardar e acompanhe quanto falta por mês.</p>
                </div>
            ) : (
                <>
                    {walletSections.map((section) => (
                        <GoalWalletSection key={section.wallet.id} section={section} onEdit={openEdit} onComplete={openComplete} onContextMenu={openMenu} />
                    ))}

                    {wishes.length > 0 ? (
                        <section className="flex flex-col gap-3">
                            <SectionTitle>Desejos sem carteira</SectionTitle>
                            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                                {wishes.map((view, index) => (
                                    <GoalCard key={view.goal.id} view={view} color={goalColor(index)} compact onEdit={() => openEdit(view)} onComplete={() => openComplete(view)} onContextMenu={(event) => openMenu(event, view)} />
                                ))}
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
            <WishlistContextMenu state={menu} actions={menuGoal ? buildWishlistContextActions(menuGoal) : []} onSelect={selectMenuAction} onClose={() => setMenu(null)} />
        </div>
    );
}
