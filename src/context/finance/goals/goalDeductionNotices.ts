import type { GoalBalance, GoalSettings, WishItem } from "../domainTypes";

export interface GoalDeductionNotice {
    goalId: string;
    amount: number;
}

/** Só aumentos de `autoDeducted` entre duas revisões viram aviso. */
export function diffGoalDeductions(prev: Map<string, GoalBalance>, next: Map<string, GoalBalance>): GoalDeductionNotice[] {
    const notices: GoalDeductionNotice[] = [];
    for (const [goalId, current] of next) {
        const amount = Math.round((current.autoDeducted - (prev.get(goalId)?.autoDeducted ?? 0)) * 100) / 100;
        if (amount > 0) notices.push({ goalId, amount });
    }
    return notices;
}

/** Saldo do header sem o dinheiro das metas ativas que não contam nele. */
export function headerBalanceExcludingGoals(
    balance: number,
    goals: WishItem[],
    balances: Map<string, GoalBalance>,
    mode: GoalSettings["headerBalanceMode"],
): number {
    return goals.reduce((total, goal) => {
        if (goal.status !== "active") return total;
        const counts = goal.countsInHeader ?? mode === "total";
        return counts ? total : total - (balances.get(goal.id)?.balance ?? 0);
    }, balance);
}

/**
 * Metas que podem marcar uma transação: ativas (ou a já marcada, `keepGoalId`) e na carteira
 * de origem ou destino — o banco rejeita as demais.
 */
export function eligibleGoalsForWallets(goals: WishItem[], walletIds: (string | null | undefined)[], keepGoalId?: string | null): WishItem[] {
    const wallets = new Set(walletIds.filter((id): id is string => Boolean(id)));
    return goals.filter((goal) => (goal.status === "active" || goal.id === keepGoalId) && goal.walletId !== null && wallets.has(goal.walletId));
}
