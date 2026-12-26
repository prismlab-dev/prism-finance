import { useMemo } from "react";
import type { Category, GoalBalance, GoalWalletBalance, PlanningBudget, Transaction, TransactionGroup, Wallet, WishItem } from "../../../context/FinanceContext";
import { useFinanceCategories, useFinanceGoalBalances, useFinancePlanning, useFinanceTransactionGroups, useFinanceTransactions, useFinanceWallets, useFinanceWishItems } from "../../../context/FinanceContext";
import { assessGoalFeasibility, averageMonthlySurplus, monthlyNeeded } from "../../../context/finance/goals/goalPlanning";
import { monthPeriod } from "../../../context/finance/recurrence/period";
import { getCurrentMonthKey } from "../planning/planningTimelineUtils";

export interface GoalView {
    goal: WishItem;
    balance: number;
    /** Reservado pela meta (antes do desconto): na seção de uma carteira, só o daquela carteira. */
    reserved: number;
    /** Onde está o dinheiro da meta, por carteira (projeção do banco). */
    wallets: GoalWalletBalance[];
    feasibility: ReturnType<typeof assessGoalFeasibility>;
}

export interface GoalWalletView {
    wallet: Wallet;
    goals: GoalView[];
    /** Cards que passam na busca; a barra sempre mostra todas. */
    visibleGoals: GoalView[];
    free: number;
}

const EMPTY_BALANCE: Omit<GoalBalance, "goalId"> = { taggedNet: 0, autoDeducted: 0, balance: 0, wallets: [] };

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
            const { balance, wallets: held } = balanceOf(goal);
            return {
                goal,
                balance,
                reserved: held.reduce((sum, item) => sum + Math.max(0, item.reserved), 0),
                wallets: held,
                feasibility: assessGoalFeasibility({ goal, balance, otherGoalsMonthly: totalMonthly - (monthlyById.get(goal.id) ?? 0), surplus, budgets, categories, groups, transactions, currentMonthKey }),
            };
        };
        const byPriority = (a: WishItem, b: WishItem) =>
            sort === "priority" ? b.priority - a.priority || b.value - a.value || a.id.localeCompare(b.id) : b.value - a.value || b.priority - a.priority || a.id.localeCompare(b.id);

        const views = active.sort(byPriority).map(toView);
        const walletSections: GoalWalletView[] = wallets
            .map((wallet) => {
                // Livre usa todas as metas da carteira; a busca só esconde cards.
                const here = views.flatMap((view) => {
                    const entry = view.wallets.find((item) => item.walletId === wallet.id);
                    return entry && entry.reserved > 0 ? [{ ...view, reserved: entry.reserved }] : [];
                });
                const reservedCents = here.reduce((sum, view) => sum + Math.round(view.reserved * 100), 0);
                const free = (Math.round(wallet.balance * 100) - reservedCents) / 100;
                return { wallet, goals: here, visibleGoals: here.filter((view) => matches(view.goal)), free };
            })
            .filter((section) => section.visibleGoals.length > 0);
        // Com dinheiro guardado em alguma carteira: em andamento; sem nada: desejo.
        const saving = views.filter((view) => view.reserved > 0);
        const wishes = views.filter((view) => view.reserved <= 0 && matches(view.goal));

        return { walletSections, saving, wishes, completed, surplus, totalMonthly };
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
