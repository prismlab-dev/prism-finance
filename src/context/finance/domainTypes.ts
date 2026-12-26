import type { RemovedInstallment } from "./removedInstallments";
import type { TeamExpense } from "./teamExpense";
import type { RecurrenceRule } from "./recurrence/types";
import type { WishItemPriority } from "../../lib/wishlistPriority";

export type TransactionType = "income" | "spending" | "transfer";
export type TransactionGroupType = "income" | "expense" | "transfer";
export type TransactionMode = "single" | "installment" | "recurring";
export type TransactionStatus = "pending" | "paid" | "cancelled" | "skipped";
export type PaymentMethod = "wallet" | "credit_card";
export type TransactionSystemKind = "invoice_payment" | "team_settlement" | "team_repayment";
export type TransactionSeriesScope = "single" | "this_and_next" | "all";
export type InvoiceStatus = "open" | "paid";
export type WalletType = "checking" | "savings" | "cash" | "investment";
export type BeneficiaryType = "person" | "cost_center" | "pet" | "other";
export type BeneficiarySource = "personal" | "family_shared";
export type CategoryType = "income" | "expense";
export type { WishItemPriority };

export interface TransactionEntity {
    id: string;
    groupId: string;
    type: TransactionType;
    value: number;
    date: string;
    inWallet: string;
    destinationWalletId: string | null;
    categoryId: string | null;
    beneficiaryId: string | null;
    tagIds: string[];
    description: string;
    status: TransactionStatus;
    installmentNumber: number | null;
    occurrenceNumber?: number | null;
    isProjected?: boolean;
    commitment?: "forecast" | "posted";
    invoiceId: string | null;
    paymentMethod: PaymentMethod;
    creditCardId: string | null;
    systemKind: TransactionSystemKind | null;
    /** Parte que conta como receita/despesa quando difere de `value`; use countedValue(). */
    ownValue?: number;
    /** Pagamento de fatura: quanto dele é parte de outros membros (conta inteiro, só informa). */
    othersShare?: number;
    /** Receita da equipe: aparece também na aba de transferências, como "equipe → carteira". */
    isTeamIncome?: boolean;
    paymentForInvoiceId?: string | null;
    goalId?: string | null;
    isNonCashSettlement?: boolean;
    invoicePaymentMeta: InvoicePaymentMeta | null;
    meta: {
        criado_em: string;
        atualizado_em: string | null;
    };
}

export interface ResolvedTransactionCategory {
    id: string | null;
    label: string;
    parentLabel: string | null;
    icon: string;
    color: string | null;
    type: CategoryType;
}

export interface TransactionListItem extends TransactionEntity {
    category: ResolvedTransactionCategory;
    beneficiary: string;
    tags: Tag[];
}

export type Transaction = TransactionListItem;

export interface StoredTransaction {
    /** When set, nullable routing fields are explicit rather than inherited. */
    routingOverride?: boolean;
    id: string;
    groupId: string;
    installmentNumber: number | null;
    occurrenceNumber?: number | null;
    isProjected?: boolean;
    commitment?: "forecast" | "posted";
    amount: number;
    scheduledDate: string;
    status: TransactionStatus;
    paidAt: string | null;
    invoiceId: string | null;
    paymentForInvoiceId?: string | null;
    /** Meta (wish item) à qual o dinheiro desta transação pertence. */
    goalId?: string | null;
    notes: string | null;
    title: string | null;
    categoryId: string | null;
    beneficiaryId: string | null;
    sourceWalletId: string | null;
    destinationWalletId: string | null;
    creditCardId: string | null;
    createdAt: string;
}

export interface TransactionGroup {
    id: string;
    userId: string | null;
    beneficiaryId: string | null;
    beneficiaryName: string;
    categoryId: string | null;
    categoryName: string;
    subcategoryName: string | null;
    title: string;
    notes: string | null;
    type: TransactionGroupType;
    transactionMode: TransactionMode;
    totalAmount: number;
    installmentCount: number | null;
    removedInstallments?: RemovedInstallment[];
    teamExpense?: TeamExpense;
    recurrenceRule: RecurrenceRule | null;
    recurrenceEndDate: string | null;
    sourceWalletId: string | null;
    destinationWalletId: string | null;
    creditCardId: string | null;
    createdAt: string;
}

export interface LedgerEntry {
    id: string;
    walletId: string;
    transactionId: string | null;
    invoiceId: string | null;
    amount: number;
    balanceAfter: number;
    description: string;
    createdAt: string;
}

export interface CreditCard {
    id: string;
    name: string;
    icon: string;
    color: string;
    limit: number;
    closingDay: number;
    dueDay: number;
    bankWalletId: string | null;
    isActive: boolean;
    createdAt: string;
}

export interface CreditCardInvoice {
    id: string;
    creditCardId: string;
    cycleKey: string;
    closingDate: string;
    dueDate: string;
    /** Posted charges only; forecasts are a separate read projection. */
    totalAmount: number;
    forecastAmount?: number;
    paidAmount: number;
    status: InvoiceStatus;
    paidAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface Wallet {
    id: string;
    name: string;
    icon: string;
    type: WalletType;
    balance: number;
    initialBalance: number;
    currency: string;
    color: string;
    isActive: boolean;
    includeInMainTotals: boolean;
    createdAt: string;
}

export interface Beneficiary {
    id: string;
    userId: string | null;
    familyId: string | null;
    source: BeneficiarySource;
    isSelfProfile: boolean;
    name: string;
    type: BeneficiaryType;
    avatarColor: string | null;
    avatarImage: string | null;
    isActive: boolean;
    sortOrder: number;
    createdAt: string;
}

export interface Category {
    id: string;
    userId: string | null;
    parentId: string | null;
    name: string;
    type: CategoryType;
    icon: string;
    color: string | null;
    isActive: boolean;
    isSystem: boolean;
    sortOrder: number;
    createdAt: string;
}

export interface Tag {
    id: string;
    userId: string | null;
    name: string;
    color: string | null;
    isActive: boolean;
    sortOrder: number;
    createdAt: string;
}

export interface WishItem {
    id: string;
    userId: string | null;
    value: number;
    categoryId: string;
    priority: WishItemPriority;
    description: string;
    link: string | null;
    imageUrl: string | null;
    isActive: boolean;
    createdAt: string;
    /** Mês alvo (yyyy-MM); null = sem mês planejado. */
    targetMonth: string | null;
    /** Mês em que começa a guardar (yyyy-MM); null = mês em que a meta foi criada. */
    startMonth: string | null;
    status: "active" | "completed";
    completedAt: string | null;
    paidAmount: number | null;
    completionTransactionId: string | null;
    /** null = segue a regra global de `GoalSettings.headerBalanceMode`. */
    countsInHeader: boolean | null;
    /** Reservas (+) e devoluções (−) de saldo de carteiras para a meta, sem transação. */
    movements: GoalMovement[];
}

/** Um movimento de dinheiro da meta numa carteira: reserva (+) ou devolução (−). */
export interface GoalMovement {
    id: string;
    walletId: string;
    amount: number;
    /** yyyy-MM-dd */
    date: string;
    note: string | null;
}

/** Quanto da meta está em uma carteira, já com o desconto automático. */
export interface GoalWalletBalance {
    walletId: string;
    reserved: number;
    deducted: number;
    balance: number;
}

/** Projeção somente leitura calculada no Postgres; o cliente nunca a envia. */
export interface GoalBalance {
    goalId: string;
    taggedNet: number;
    autoDeducted: number;
    balance: number;
    wallets: GoalWalletBalance[];
}

export interface GoalSettings {
    deductionRule: "lowest_priority_first" | "proportional" | "fixed_goal";
    deductionGoalId: string | null;
    headerBalanceMode: "free_only" | "total";
}

export interface TransactionTag {
    transactionId: string;
    tagId: string;
}

export interface PlanningSimulatedExpense {
    id: string;
    monthKey: string;
    description: string;
    /** Valor total; quando parcelada, é dividido em `installmentCount` meses a partir de `monthKey`. */
    amount: number;
    installmentCount?: number;
    createdAt: string;
}

export interface PlanningSimulatedIncome {
    id: string;
    monthKey: string;
    description: string;
    amount: number;
    createdAt: string;
}

export interface PlanningRevenueOverride {
    monthKey: string;
    amount: number;
    updatedAt: string;
}

/**
 * Uma regra de orçamento. `category` com categoria-pai também casa as subcategorias;
 * `text` procura o trecho na descrição, sem diferenciar maiúsculas e acentos.
 */
export type PlanningBudgetRule =
    | { kind: "category"; categoryId: string }
    | { kind: "recurring"; groupId: string }
    | { kind: "tag"; tagId: string }
    | { kind: "beneficiary"; beneficiaryId: string }
    | { kind: "wallet"; walletId: string }
    | { kind: "creditCard"; creditCardId: string }
    | { kind: "text"; text: string };

export type PlanningBudgetRuleKind = PlanningBudgetRule["kind"];

export interface PlanningBudget {
    id: string;
    name: string;
    /** A despesa entra se atender a pelo menos uma regra daqui... */
    include: PlanningBudgetRule[];
    /** ...e a nenhuma daqui. */
    exclude: PlanningBudgetRule[];
    /** Teto mensal de gastos. */
    amount: number;
    /** Percentual do teto (1–100) a partir do qual o orçamento entra em alerta. */
    alertPercent: number;
    /** Nome do ícone escolhido; ausente segue a primeira regra. */
    icon?: string;
    createdAt: string;
}

export interface ReportPeriod {
    startMonth: string;
    endMonth: string;
}

export interface PlanningState {
    simulatedExpenses: PlanningSimulatedExpense[];
    simulatedIncomes: PlanningSimulatedIncome[];
    revenueOverrides: PlanningRevenueOverride[];
    budgets: PlanningBudget[];
    disabledInheritedExpenseIds: string[];
    disabledIncomeIds: string[];
    disabledSimulatedExpenseIds: string[];
    disabledSimulatedIncomeIds: string[];
    /** Tabelas do Planejamento ignoradas, como `${monthKey}:${tabela}`. */
    ignoredPlanningTables: string[];
    /** Linhas de meta nas projeções com o padrão invertido: "previsto" vem desligado, "guardado" vem ligado. */
    toggledGoalProjectionIds: string[];
    /** Orçamentos cujo teto entra na projeção, como `${monthKey}:${budgetId}`. */
    simulatedBudgetMonths: string[];
    /** Mês (yyyy-MM) em que o planejamento cobra a fatura, por id da fatura; ausente = mês do vencimento. */
    invoiceMonthOverrides: Record<string, string>;
    timelineSelectedWalletIds: string[];
    timelineSelectedCreditCardIds: string[];
    timelineCompareMode: boolean;
    timelineHorizontalMode: boolean;
    timelineMonthCount: 3 | 6 | 9 | 12;
    reportsSelectedWalletIds: string[];
    reportsSelectedCreditCardIds: string[];
    reportsPeriod: ReportPeriod;
}

export interface FinanceSnapshot {
    despesas: number;
    receitas: number;
    wallets: Wallet[];
    creditCards: CreditCard[];
    creditCardInvoices: CreditCardInvoice[];
    favoriteCreditCardId: string | null;
    transactionGroups: TransactionGroup[];
    transactions: StoredTransaction[];
    ledgerEntries: LedgerEntry[];
    beneficiaries: Beneficiary[];
    categories: Category[];
    tags: Tag[];
    wishItems: WishItem[];
    transactionTags: TransactionTag[];
    planning: PlanningState;
    goalBalances: GoalBalance[];
    goalSettings: GoalSettings;
}

export interface TransactionDraft {
    id?: string;
    type?: TransactionType | TransactionGroupType;
    value?: number;
    amount?: number;
    date?: string;
    scheduledDate?: string;
    inWallet?: string;
    walletId?: string;
    destinationWalletId?: string | null;
    paymentMethod?: PaymentMethod;
    creditCardId?: string | null;
    invoiceId?: string | null;
    categoryId?: string | null;
    category?: {
        principal?: string;
        sub?: string | null;
    };
    beneficiaryId?: string | null;
    beneficiary?: string;
    tagIds?: string[];
    description?: string;
    status?: TransactionStatus | boolean;
    notes?: string;
    groupId?: string;
    transactionMode?: TransactionMode;
    installmentCount?: number | null;
    ignoredInstallmentsCount?: number | null;
    /** Valor de cada parcela; ausente divide o total igualmente. A soma prevalece sobre o total. */
    installmentAmounts?: number[] | null;
    /** Compra que já começou: as parcelas antes desta ficam só como registro na série. */
    firstInstallment?: number;
    /** Id de cada parcela, por posição; nulo gera um. */
    installmentIds?: (string | null)[];
    commitment?: "forecast" | "posted";
    recurrenceRule?: Partial<RecurrenceRule> | null;
    recurrenceEndDate?: string | null;
    /** Despesa ou acerto da equipe, gravado no grupo pessoal. */
    teamExpense?: TeamExpense;
    /** Meta à qual a transação pertence; o banco exige que ela toque a carteira da meta. */
    goalId?: string | null;
}


export interface InvoicePaymentMeta {
    invoiceId: string;
    creditCardId: string;
}
