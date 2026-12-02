import { useMemo } from "react";
import type { Category, GoalBalance, PlanningBudget, Transaction, TransactionGroup, Wallet, WishItem } from "../../../context/FinanceContext";
import { useFinanceCategories, useFinanceGoalBalances, useFinancePlanning, useFinanceTransactionGroups, useFinanceTransactions, useFinanceWallets, useFinanceWishItems } from "../../../context/FinanceContext";
import { assessGoalFeasibility, averageMonthlySurplus, monthlyNeeded } from "../../../context/finance/goals/goalPlanning";
import { monthPeriod } from "../../../context/finance/recurrence/period";
import { getCurrentMonthKey } from "../planning/planningTimelineUtils";

export interface GoalView {
    goal: WishItem;
    balance: number;
    /** Parte da carteira reservada pela meta: max(0, taggedNet). */
    reserved: number;
    feasibility: ReturnType<typeof assessGoalFeasibility>;
}

export interface GoalWalletView {
    wallet: Wallet;
    goals: GoalView[];
    /** Cards que passam na busca; a barra sempre mostra todas. */
    visibleGoals: GoalView[];
    free: number;
}

const EMPTY_BALANCE: Omit<GoalBalance, "goalId"> = { taggedNet: 0, autoDeducted: 0, balance: 0 };

export type GoalSort = "price" | "priority";

export interface GroupGoalsInput {
    wishItems: WishItem[];
    wallets: Wallet[];
    balances: Map<string, GoalBalance>;
    categories: Category[];
    groups?: TransactionGroup[];
    budgets: PlanningBudget[];
    transactions: Transaction[];
    currentMonthKey: string;
    searchTerm: string;
    sort: GoalSort;
}

export function groupGoals({ wishItems, wallets, balances, categories, groups, budgets, transactions, currentMonthKey, searchTerm, sort }: GroupGoalsInput) {
        const categoryName = new Map(categories.map((category) => [category.id, category.name]));
        const query = searchTerm.trim().toLocaleLowerCase("pt-BR");
        const matches = (goal: WishItem) => !query || [goal.description, categoryName.get(goal.categoryId) ?? "", goal.link ?? ""].join(" ").toLocaleLowerCase("pt-BR").includes(query);
        const goals = wishItems.filter((item) => item.isActive);
        const active = goals.filter((goal) => goal.status === "active");
        const completed = goals.filter((goal) => goal.status === "completed" && matches(goal)).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
        const surplus = averageMonthlySurplus(transactions, currentMonthKey);
        const balanceOf = (goal: WishItem) => balances.get(goal.id) ?? { goalId: goal.id, ...EMPTY_BALANCE };
        const monthlyById = new Map(active.map((goal) => [goal.id, monthlyNeeded(goal, balanceOf(goal).balance, currentMonthKey) ?? 0]));
        const totalMonthly = [...monthlyById.values()].reduce((sum, value) => sum + value, 0);

        const toView = (goal: WishItem): GoalView => {
            const { balance, taggedNet } = balanceOf(goal);
            return {
                goal,
                balance,
                reserved: Math.max(0, taggedNet),
                feasibility: assessGoalFeasibility({ goal, balance, otherGoalsMonthly: totalMonthly - (monthlyById.get(goal.id) ?? 0), surplus, budgets, categories, groups, transactions, currentMonthKey }),
            };
        };
        const byPriority = (a: WishItem, b: WishItem) =>
            sort === "priority" ? b.priority - a.priority || b.value - a.value || a.id.localeCompare(b.id) : b.value - a.value || b.priority - a.priority || a.id.localeCompare(b.id);

        const walletSections: GoalWalletView[] = wallets
            .map((wallet) => {
                // Livre usa todas as metas da carteira; a busca só esconde cards.
                const views = active.filter((goal) => goal.walletId === wallet.id).sort(byPriority).map(toView);
                const reservedCents = views.reduce((sum, view) => sum + Math.round(view.reserved * 100), 0);
                const free = (Math.round(wallet.balance * 100) - reservedCents) / 100;
                return { wallet, goals: views, visibleGoals: views.filter((view) => matches(view.goal)), free };
            })
            .filter((section) => section.visibleGoals.length > 0);
        const walletIds = new Set(wallets.map((wallet) => wallet.id));
        const wishes = active.filter((goal) => (!goal.walletId || !walletIds.has(goal.walletId)) && matches(goal)).sort(byPriority).map(toView);

        return { walletSections, wishes, completed };
}

export function useGoalsPage(searchTerm: string, sort: GoalSort) {
    const wishItems = useFinanceWishItems();
    const wallets = useFinanceWallets();
    const balances = useFinanceGoalBalances();
    const categories = useFinanceCategories();
    const groups = useFinanceTransactionGroups();
    const { budgets } = useFinancePlanning();
    const currentMonthKey = getCurrentMonthKey();
    // Sobra usa os 3 últimos meses fechados; sugestões de categoria usam 7.
    const transactions = useFinanceTransactions(useMemo(() => monthPeriod(currentMonthKey, 7), [currentMonthKey]));

    return useMemo(
        () => groupGoals({ wishItems, wallets, balances, categories, groups, budgets, transactions, currentMonthKey, searchTerm, sort }),
        [balances, budgets, categories, groups, currentMonthKey, searchTerm, sort, transactions, wallets, wishItems],
    );
}
