import type { PlanningSimulatedExpense } from "../../../context/FinanceContext";
import type { PlanningTableId } from "./planningTables";

export type ItemIconTone = "expense" | "income" | "wishlist" | "neutral" | "simulation";
export type SimulatedIncomeSource = "simulated_income" | "legacy_override";
export type PlanningTab = "timeline" | "reports" | "budgets";

export interface IncomeItem {
    id: string;
    source: "transaction" | "transfer";
    transactionId?: string;
    label: string;
    /** Dia do mês em que o valor cai. */
    day?: number;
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
    source: "transaction" | "transfer" | "invoice";
    transactionId?: string;
    invoiceId?: string;
    /** Mês de vencimento real da fatura (só para `source === "invoice"`). */
    dueMonthKey?: string;
    /** Preenchido só no item fantasma: a fatura vence neste mês, mas o planejamento a cobra em outro. */
    movedToMonthKey?: string;
    label: string;
    /** Dia do mês (vencimento, para fatura). */
    day?: number;
    amount: number;
    iconName: string | null;
    isDisabled: boolean;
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
    /** Transferências entre carteiras selecionadas: não mudam o saldo, só exibição. */
    internalTransferItems: InheritedExpenseItem[];
    /** Faturas que vencem neste mês mas foram movidas para outro; só exibição, fora dos totais. */
    movedInvoiceItems: InheritedExpenseItem[];
}

/** Linha de meta nas projeções. `amount` positivo sai do saldo livre quando ativa. */
export interface GoalProjectionItem {
    id: string;
    wishItemId: string;
    /** previsto (quanto a meta pede no mês) ou guardado (o que de fato foi para ela). */
    kind: "expected" | "saved";
    label: string;
    amount: number;
    isDisabled: boolean;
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
    /** Tabelas que o usuário tirou da conta neste mês. */
    ignoredTables: Set<PlanningTableId>;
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
    goalItems: GoalProjectionItem[];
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

