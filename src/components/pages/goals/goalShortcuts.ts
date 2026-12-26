import type { WishItem } from "../../../context/FinanceContext";
import { firstSavingMonth } from "../../../context/finance/goals/goalPlanning";

const monthIndex = (monthKey: string) => {
    const [year, month] = monthKey.split("-").map(Number);
    return year * 12 + month - 1;
};

/** Quantas parcelas até o mês alvo (conta o mês final); nulo sem mês alvo. */
export function savingMonthCount(goal: Pick<WishItem, "startMonth" | "createdAt" | "targetMonth">, currentMonthKey: string): number | null {
    if (!goal.targetMonth) return null;
    return Math.max(1, monthIndex(goal.targetMonth) - monthIndex(firstSavingMonth(goal, currentMonthKey)) + 1);
}

export interface AmountShortcut {
    name: string;
    value: number;
}

/**
 * Valores de um clique embaixo do campo. Acima do limite sobra só "Usar <limite>";
 * sem limite positivo ou parcela, o atalho não aparece.
 */
export function amountShortcuts(input: { direction: "save" | "withdraw"; amount: number; limit: number; monthly: number | null }): AmountShortcut[] {
    const { direction, amount, limit, monthly } = input;
    if (limit <= 0) return [];
    if (amount > limit + 0.001) return [{ name: "Usar", value: limit }];
    if (direction === "withdraw") return [{ name: "Tudo desta carteira", value: limit }];
    const installment = monthly ? [{ name: "Parcela do mês", value: monthly }] : [];
    return [...installment, { name: "Todo o livre", value: limit }];
}
