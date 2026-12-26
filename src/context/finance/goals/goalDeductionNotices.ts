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
    countsWallet: (walletId: string) => boolean = () => true,
): number {
    return goals.reduce((total, goal) => {
        if (goal.status !== "active" || (goal.countsInHeader ?? mode === "total")) return total;
        // Só o que está em carteiras que entram no saldo principal sai dele.
        const held = (balances.get(goal.id)?.wallets ?? []).reduce((sum, item) => sum + (countsWallet(item.walletId) ? item.balance : 0), 0);
        return total - held;
    }, balance);
}

