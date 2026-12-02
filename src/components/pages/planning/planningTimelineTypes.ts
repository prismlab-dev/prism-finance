import type { PlanningSimulatedExpense } from "../../../context/FinanceContext";

export type BalanceTone = "positive" | "tight" | "negative";
export type ItemIconTone = "expense" | "income" | "wishlist" | "neutral";
export type SimulatedIncomeSource = "simulated_income" | "legacy_override";
export type PlanningPanel = "income" | "inherited_expenses" | "movements" | "projections";
export type PlanningTab = "timeline" | "reports" | "budgets";

export interface IncomeItem {
    id: string;
    source: "transaction";
    transactionId: string;
    label: string;
    amount: number;
    iconName: string | null;
    isDisabled: boolean;
}

export interface SimulatedIncomeItem {
    id: string;
    label: string;
    amount: number;
    iconName: string | null;
    source: SimulatedIncomeSource;
    isDisabled: boolean;
    overrideMonthKey?: string;
}

export interface InheritedExpenseItem {
    id: string;
    source: "transaction" | "invoice";
    transactionId?: string;
    invoiceId?: string;
    /** Mês de vencimento real da fatura (só para `source === "invoice"`). */
    dueMonthKey?: string;
    /** Preenchido só no item fantasma: a fatura vence neste mês, mas o planejamento a cobra em outro. */
    movedToMonthKey?: string;
    label: string;
    amount: number;
    iconName: string | null;
    isDisabled: boolean;
}

/** Transferência ou acerto de equipe: mexe no saldo, mas não é receita nem despesa. `amount` tem sinal. */
export interface MovementItem {
    id: string;
    kind: "transfer" | "team_settlement";
    transactionId: string;
    label: string;
    amount: number;
}

export interface MonthReality {
    originalIncome: number;
    activeIncome: number;
    originalIncomeCount: number;
    activeIncomeCount: number;
    incomeItems: IncomeItem[];
    walletSpendings: number;
    invoiceSpendings: number;
    inheritedExpenses: number;
    activeInheritedExpenses: number;
    disabledInheritedExpenses: number;
    inheritedItems: InheritedExpenseItem[];
    /** Faturas que vencem neste mês mas foram movidas para outro; só exibição, fora dos totais. */
    movedInvoiceItems: InheritedExpenseItem[];
    movementItems: MovementItem[];
    /** Soma de `movementItems`; entra no balanço do mês. */
    movementNet: number;
}

export interface WishlistProjectionItem {
    id: string;
    wishItemId: string;
    monthKey: string;
    label: string;
    amount: number;
    createdAt: string;
}

export interface BudgetProjectionItem {
    budgetId: string;
    label: string;
    /** Teto mensal do orçamento. */
    amount: number;
}

export interface SimulatedExpenseItem extends PlanningSimulatedExpense {
    isDisabled: boolean;
    /** Parcela exibida neste mês (1-based) quando a projeção é parcelada; `amount` já é o valor da parcela. */
    installmentNumber?: number;
}

export interface MonthProjection extends MonthReality {
    monthKey: string;
    monthLabel: string;
    shortMonthLabel: string;
    year: string;
    isCurrentMonth: boolean;
    openingMonthBalance: number;
    simulatedIncome: number;
    simulatedIncomeItems: SimulatedIncomeItem[];
    currentIncome: number;
    simulatedExpenses: number;
    simulatedExpenseItems: SimulatedExpenseItem[];
    wishlistExpenseItems: WishlistProjectionItem[];
    budgetExpenseItems: BudgetProjectionItem[];
    originalMonthBalance: number;
    currentMonthBalance: number;
    originalAccumulated: number;
    currentAccumulated: number;
}

export interface TimelineProjection {
    openingBalance: number;
    months: MonthProjection[];
}

export const TIMELINE_MONTH_OPTIONS = [3, 6, 9, 12] as const;
export const DEFAULT_TIMELINE_MONTHS = 9;
/** Até onde um link (`?month=`, metas) pode levar o Planejamento: 10 anos à frente do mês atual. */
export const PLANNING_MAX_HORIZON_MONTHS = 120;

export const BALANCE_TONE_CLASS_NAMES: Record<BalanceTone, string> = {
    negative: "text-red-300",
    tight: "text-amber-300",
    positive: "text-emerald-300",
};
