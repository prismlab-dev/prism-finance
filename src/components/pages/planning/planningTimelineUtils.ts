import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type {
    CreditCard,
    CreditCardInvoice,
    LedgerEntry,
    PlanningSimulatedIncome,
    PlanningState,
    Transaction,
    Wallet,
    WishItem,
} from "../../../context/FinanceContext";
import { splitAmountAcrossInstallments } from "../../../context/finance/helpers";
import { countedValue, invoiceOwnRatios } from "../../../context/finance/teamExpense";
import { getMonthKeyFromDateValue } from "../../../context/financeTypes";
import { parseAppDate } from "../../../lib/localDate";
import { transactionSettlementDate } from "../../../lib/transactionSettlementDate";
import {
    DEFAULT_TIMELINE_MONTHS,
    PLANNING_MAX_HORIZON_MONTHS,
    TIMELINE_MONTH_OPTIONS,
    type InheritedExpenseItem,
    type MonthReality,
    type SimulatedExpenseItem,
    type SimulatedIncomeItem,
    type TimelineProjection,
    type GoalProjectionItem,
    type BudgetProjectionItem,
} from "./planningTimelineTypes";
import { currencyFormatter } from "../../../lib/formatters";
import { firstSavingMonth, monthlyNeeded } from "../../../context/finance/goals/goalPlanning";
import { isIncludedStatus } from "./planningPageShared";
import { getCurrentMonthKey, monthKeyToDate, shiftMonth } from "../../../lib/monthKey";
import { roundToCents, capitalizeLabel } from "../../../lib/primitives";
import { countedInheritedItems, getIgnoredTables, isSimulatedExpenseDisabled, type PlanningTableId } from "./planningTables";
export { roundToCents } from "../../../lib/primitives";

const MONTH_KEY_FORMAT = "yyyy-MM";
const TRANSFER_ICON_NAME = "arrow-right-left";
const INHERITED_EXPENSE_SOURCE_ORDER: Record<InheritedExpenseItem["source"], number> = {
    transaction: 0,
    transfer: 1,
    invoice: 2,
};

export { getCurrentMonthKey };

function getMonthOffset(fromMonthKey: string, toMonthKey: string): number | null {
    const fromMonth = monthKeyToDate(fromMonthKey);
    const toMonth = monthKeyToDate(toMonthKey);

    if (!fromMonth || !toMonth) {
        return null;
    }

    return (toMonth.getFullYear() - fromMonth.getFullYear()) * 12 + (toMonth.getMonth() - fromMonth.getMonth());
}

/** Mês pedido por link dentro do horizonte; antes do atual ou inválido → null, além do horizonte → último mês dele. */
/** Mês que a lista sabe mostrar: de `pastMonths` atrás até o horizonte máximo. */
export function clampPlanningMonthKey(monthKey: string, currentMonthKey: string, pastMonths: number): string {
    const first = shiftMonth(currentMonthKey, -pastMonths);
    return monthKey < first ? first : (resolvePlanningMonthKey(monthKey, currentMonthKey) ?? monthKey);
}

export function resolvePlanningMonthKey(monthKey: string, currentMonthKey: string): string | null {
    const offset = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey) ? getMonthOffset(currentMonthKey, monthKey) : null;
    if (offset === null || offset < 0) return null;
    return offset < PLANNING_MAX_HORIZON_MONTHS ? monthKey : shiftMonth(currentMonthKey, PLANNING_MAX_HORIZON_MONTHS - 1);
}

function formatMonthLabel(monthKey: string, pattern = "MMMM 'de' yyyy"): string {
    const parsedMonth = monthKeyToDate(monthKey);
    return parsedMonth ? capitalizeLabel(format(parsedMonth, pattern, { locale: ptBR }).replace(".", "")) : monthKey;
}

export function formatCurrency(value: number): string {
    return currencyFormatter.format(roundToCents(value));
}

export function parseCurrencyInput(input: string): number {
    const compact = input.trim().replace(/[^\d,.-]/g, "");
    if (!compact) {
        return 0;
    }

    const normalized = compact.includes(",") ? compact.replace(/\./g, "").replace(",", ".") : compact;
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) {
        return 0;
    }

    return roundToCents(Math.max(0, Math.abs(parsed)));
}

function getTransactionDisplayName(transaction: Transaction): string {
    return transaction.description.trim() || "Sem descrição";
}

function getMonthStartTime(monthKey: string): number {
    return monthKeyToDate(monthKey)?.getTime() ?? Date.now();
}

function getOpeningBalance(monthKey: string, wallets: Wallet[], ledgerEntries: LedgerEntry[]): number {
    const activeWallets = wallets.filter((wallet) => wallet.isActive);
    const activeWalletIds = new Set(activeWallets.map((wallet) => wallet.id));
    const monthStartTime = getMonthStartTime(monthKey);
    const initialBalance = activeWallets.reduce((sum, wallet) => sum + wallet.initialBalance, 0);
    const ledgerBeforeMonth = ledgerEntries.reduce((sum, entry) => {
        if (!activeWalletIds.has(entry.walletId)) {
            return sum;
        }

        const entryDate = parseAppDate(entry.createdAt);
        if (!entryDate || entryDate.getTime() >= monthStartTime) {
            return sum;
        }

        return sum + entry.amount;
    }, 0);

    return roundToCents(initialBalance + ledgerBeforeMonth);
}

function sumAmounts<T extends { amount: number }>(items: T[]): number {
    return roundToCents(items.reduce((sum, item) => sum + item.amount, 0));
}

function pushPlanningItemByMonth<T extends { monthKey: string }>(map: Map<string, T[]>, item: T) {
    const items = map.get(item.monthKey) ?? [];
    items.push(item);
    map.set(item.monthKey, items);
}

function getMonthReality(params: {
    monthKey: string;
    wallets: Wallet[];
    creditCards: CreditCard[];
    creditCardInvoices: CreditCardInvoice[];
    transactions: Transaction[];
    disabledInheritedExpenseIds: Set<string>;
    disabledIncomeIds: Set<string>;
    invoiceMonthOverrides: Record<string, string>;
    ignoredTables: Set<PlanningTableId>;
}): MonthReality {
    const { monthKey, wallets, creditCards, creditCardInvoices, transactions, disabledInheritedExpenseIds, disabledIncomeIds, invoiceMonthOverrides, ignoredTables } = params;
    const activeWalletIds = new Set(wallets.filter((wallet) => wallet.isActive).map((wallet) => wallet.id));
    const activeCardIds = new Set(creditCards.filter((card) => card.isActive).map((card) => card.id));
    const cardNameById = new Map(creditCards.map((card) => [card.id, card.name]));

    let income = 0;
    let walletSpendings = 0;
    const incomeItems: MonthReality["incomeItems"] = [];
    const inheritedItems: MonthReality["inheritedItems"] = [];
    const internalTransferItems: MonthReality["internalTransferItems"] = [];

    // A fatura sai inteira; a parte dos outros volta como transferência de entrada.
    const addTeamReimbursement = (id: string, label: string, amount: number, isExpenseDisabled: boolean) => {
        if (amount < 0.01) return;
        income += amount;
        incomeItems.push({ id, source: "transfer", label, amount: roundToCents(amount), iconName: TRANSFER_ICON_NAME, isDisabled: isExpenseDisabled || disabledIncomeIds.has(id) });
    };

    for (const entry of transactions) {
        // Só a minha parte; repasse e reembolso de equipe ficam de fora.
        if (entry.ownValue === 0) continue;
        const transaction = entry.ownValue === undefined ? entry : { ...entry, value: entry.ownValue };
        const cashDate = transaction.status === "paid" ? transactionSettlementDate(transaction) : parseAppDate(transaction.date);
        if (transaction.isNonCashSettlement || !isIncludedStatus(transaction.status) || !cashDate || format(cashDate, MONTH_KEY_FORMAT) !== monthKey) {
            continue;
        }

        if (transaction.type === "income") {
            if (activeWalletIds.has(transaction.inWallet)) {
                income += transaction.value;
                incomeItems.push({
                    id: `income-transaction:${transaction.id}`,
                    source: "transaction",
                    transactionId: transaction.id,
                    label: getTransactionDisplayName(transaction),
                    day: cashDate.getDate(),
                    amount: roundToCents(transaction.value),
                    iconName: transaction.category.icon,
                    isDisabled: disabledIncomeIds.has(`income-transaction:${transaction.id}`),
                });
            }
            continue;
        }

        if (transaction.type === "transfer") {
            if (transaction.destinationWalletId !== null && activeWalletIds.has(transaction.inWallet) && activeWalletIds.has(transaction.destinationWalletId)) {
                internalTransferItems.push({
                    id: `transfer-internal:${transaction.id}`,
                    source: "transfer",
                    transactionId: transaction.id,
                    label: getTransactionDisplayName(transaction),
                    day: cashDate.getDate(),
                    amount: roundToCents(transaction.value),
                    iconName: TRANSFER_ICON_NAME,
                    isDisabled: false,
                });
                continue;
            }

            if (transaction.destinationWalletId !== null && activeWalletIds.has(transaction.destinationWalletId)) {
                income += transaction.value;
                incomeItems.push({
                    id: `income-transfer:${transaction.id}`,
                    source: "transfer",
                    transactionId: transaction.id,
                    label: getTransactionDisplayName(transaction),
                    day: cashDate.getDate(),
                    amount: roundToCents(transaction.value),
                    iconName: TRANSFER_ICON_NAME,
                    isDisabled: disabledIncomeIds.has(`income-transfer:${transaction.id}`),
                });
            }

            if (activeWalletIds.has(transaction.inWallet)) {
                walletSpendings += transaction.value;
                inheritedItems.push({
                    id: `transfer:${transaction.id}`,
                    source: "transfer",
                    transactionId: transaction.id,
                    label: getTransactionDisplayName(transaction),
                    day: cashDate.getDate(),
                    amount: roundToCents(transaction.value),
                    iconName: TRANSFER_ICON_NAME,
                    isDisabled: disabledInheritedExpenseIds.has(`transfer:${transaction.id}`),
                });
            }
            continue;
        }

        if (transaction.type === "spending" && transaction.paymentMethod !== "credit_card" && activeWalletIds.has(transaction.inWallet)) {
            walletSpendings += transaction.value;
            inheritedItems.push({
                id: `transaction:${transaction.id}`,
                source: "transaction",
                transactionId: transaction.id,
                label: getTransactionDisplayName(transaction),
                day: cashDate.getDate(),
                amount: roundToCents(transaction.value),
                iconName: transaction.category.icon,
                isDisabled: disabledInheritedExpenseIds.has(`transaction:${transaction.id}`),
            });
            if (transaction.paymentForInvoiceId) {
                addTeamReimbursement(`income-team:${transaction.id}`, `Reembolso da equipe (${getTransactionDisplayName(transaction)})`, transaction.othersShare ?? 0, ignoredTables.has("expense") || disabledInheritedExpenseIds.has(`transaction:${transaction.id}`));
            }
        }
    }

    let invoiceSpendings = 0;
    const ownRatios = invoiceOwnRatios(transactions);
    const movedInvoiceItems: InheritedExpenseItem[] = [];
    for (const invoice of creditCardInvoices) {
        const dueMonthKey = getMonthKeyFromDateValue(invoice.dueDate);
        const chargeMonthKey = invoiceMonthOverrides[invoice.id] ?? dueMonthKey;
        if (!activeCardIds.has(invoice.creditCardId) || (chargeMonthKey !== monthKey && dueMonthKey !== monthKey)) {
            continue;
        }

        const forecastAmount = invoice.forecastAmount ?? 0;
        const openAmount = roundToCents(Math.max(0, invoice.totalAmount - invoice.paidAmount) + forecastAmount);
        if (openAmount <= 0) {
            continue;
        }

        const cardLabel = `Fatura ${cardNameById.get(invoice.creditCardId) ?? "cartão"}`;
        if (chargeMonthKey !== monthKey) {
            movedInvoiceItems.push({
                id: `invoice-moved:${invoice.id}`,
                source: "invoice",
                invoiceId: invoice.id,
                dueMonthKey,
                movedToMonthKey: chargeMonthKey,
                label: `${cardLabel} (movida para ${formatMonthLabel(chargeMonthKey, "MMM/yy")})`,
                amount: openAmount,
                iconName: null,
                isDisabled: true,
            });
            continue;
        }

        invoiceSpendings += openAmount;
        addTeamReimbursement(`income-team:${invoice.id}`, `Reembolso da equipe (${cardLabel})`, Math.max(0, invoice.totalAmount - invoice.paidAmount) * (1 - (ownRatios.get(invoice.id) ?? 1)), ignoredTables.has("invoice") || disabledInheritedExpenseIds.has(`invoice:${invoice.id}`));
        inheritedItems.push({
            id: `invoice:${invoice.id}`,
            source: "invoice",
            invoiceId: invoice.id,
            dueMonthKey,
            day: parseAppDate(invoice.dueDate)?.getDate(),
            label: `${cardLabel}${chargeMonthKey !== dueMonthKey ? ` (de ${formatMonthLabel(dueMonthKey, "MMM/yy")})` : ""}`,
            amount: openAmount,
            iconName: null,
            isDisabled: disabledInheritedExpenseIds.has(`invoice:${invoice.id}`),
        });
    }

    incomeItems.sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" }));
    inheritedItems.sort((a, b) => {
        if (a.source !== b.source) {
            return INHERITED_EXPENSE_SOURCE_ORDER[a.source] - INHERITED_EXPENSE_SOURCE_ORDER[b.source];
        }
        return a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" });
    });

    const inheritedExpenses = roundToCents(walletSpendings + invoiceSpendings);
    const countedIncomeItems = incomeItems.filter((item) => !item.isDisabled && !ignoredTables.has(item.source === "transfer" ? "transfers" : "income"));
    const disabledInheritedExpenses = sumAmounts(countedInheritedItems(inheritedItems, ignoredTables).filter((item) => item.isDisabled));

    return {
        originalIncome: roundToCents(income),
        activeIncome: sumAmounts(countedIncomeItems),
        originalIncomeCount: incomeItems.length,
        activeIncomeCount: countedIncomeItems.length,
        incomeItems,
        walletSpendings: roundToCents(walletSpendings),
        invoiceSpendings: roundToCents(invoiceSpendings),
        inheritedExpenses,
        activeInheritedExpenses: roundToCents(inheritedExpenses - disabledInheritedExpenses),
        disabledInheritedExpenses,
        inheritedItems,
        internalTransferItems,
        movedInvoiceItems,
    };
}

export function buildTimelineProjection(params: {
    wallets: Wallet[];
    creditCards: CreditCard[];
    creditCardInvoices: CreditCardInvoice[];
    transactions: Transaction[];
    ledgerEntries: LedgerEntry[];
    wishItems: WishItem[];
    /** Saldo de cada meta (goal_balances), para o valor previsto por mês. */
    goalBalances?: Map<string, number>;
    planning: PlanningState;
    monthsToShow: number;
    pastMonthsToShow?: number;
    pinnedMonthKey?: string | null;
    /** Teto de cada orçamento simulado, por mês. */
    budgetItemsByMonth?: Map<string, BudgetProjectionItem[]>;
    /** Despesas de cada orçamento por mês (`buildBudgetSpendingByMonth`): as ativas abatem o teto. */
    budgetSpendingByMonth?: Map<string, Map<string, Transaction[]>>;
}): TimelineProjection {
    const currentMonth = getCurrentMonthKey();
    const safeMonthsToShow = TIMELINE_MONTH_OPTIONS.includes(params.monthsToShow as (typeof TIMELINE_MONTH_OPTIONS)[number]) ? params.monthsToShow : DEFAULT_TIMELINE_MONTHS;
    const pinnedMonthOffset = params.pinnedMonthKey ? getMonthOffset(currentMonth, params.pinnedMonthKey) : null;
    const monthsToBuild = pinnedMonthOffset !== null && pinnedMonthOffset >= 0 ? Math.max(safeMonthsToShow, Math.min(pinnedMonthOffset + 1, PLANNING_MAX_HORIZON_MONTHS)) : safeMonthsToShow;
    const pastMonthsToShow = Math.max(0, params.pastMonthsToShow ?? 0);
    const monthKeys = Array.from({ length: pastMonthsToShow + monthsToBuild }, (_, index) => shiftMonth(currentMonth, index - pastMonthsToShow));
    const openingBalance = getOpeningBalance(currentMonth, params.wallets, params.ledgerEntries);
    const disabledInheritedExpenseIds = new Set(params.planning.disabledInheritedExpenseIds ?? []);
    const disabledIncomeIds = new Set(params.planning.disabledIncomeIds ?? []);
    const disabledSimulatedExpenseIds = new Set(params.planning.disabledSimulatedExpenseIds ?? []);
    const disabledSimulatedIncomeIds = new Set(params.planning.disabledSimulatedIncomeIds ?? []);
    const revenueOverridesByMonth = new Map(params.planning.revenueOverrides.map((override) => [override.monthKey, override]));
    const simulatedExpensesByMonth = new Map<string, Omit<SimulatedExpenseItem, "isDisabled">[]>();
    const simulatedIncomesByMonth = new Map<string, PlanningSimulatedIncome[]>();

    params.planning.simulatedExpenses.forEach((expense) => {
        if (!expense.installmentCount) {
            pushPlanningItemByMonth(simulatedExpensesByMonth, expense);
            return;
        }

        splitAmountAcrossInstallments(expense.amount, expense.installmentCount).forEach((amount, index) => {
            pushPlanningItemByMonth(simulatedExpensesByMonth, { ...expense, monthKey: shiftMonth(expense.monthKey, index), amount, installmentNumber: index + 1 });
        });
    });

    params.planning.simulatedIncomes.forEach((income) => {
        pushPlanningItemByMonth(simulatedIncomesByMonth, income);
    });

    const goalItemsByMonth = buildGoalProjectionItems({
        goals: params.wishItems.filter(isPlannableGoal),
        goalBalances: params.goalBalances ?? new Map(),
        transactions: params.transactions,
        walletIds: new Set(params.wallets.filter((wallet) => wallet.isActive).map((wallet) => wallet.id)),
        toggledIds: new Set(params.planning.toggledGoalProjectionIds ?? []),
        currentMonth,
    });

    const firstOpeningBalance = pastMonthsToShow > 0 ? getOpeningBalance(monthKeys[0], params.wallets, params.ledgerEntries) : openingBalance;
    let originalAccumulated = firstOpeningBalance;
    let currentAccumulated = firstOpeningBalance;

    return {
        openingBalance,
        months: monthKeys.map((monthKey) => {
            // Meses passados nao podem deslocar a projecao: o mes atual sempre parte do saldo real do ledger.
            if (monthKey === currentMonth) {
                originalAccumulated = openingBalance;
                currentAccumulated = openingBalance;
            }

            const openingMonthBalance = currentAccumulated;
            const ignoredTables = getIgnoredTables(params.planning.ignoredPlanningTables ?? [], monthKey);
            const reality = getMonthReality({
                monthKey,
                wallets: params.wallets,
                creditCards: params.creditCards,
                creditCardInvoices: params.creditCardInvoices,
                transactions: params.transactions,
                disabledInheritedExpenseIds,
                disabledIncomeIds,
                invoiceMonthOverrides: params.planning.invoiceMonthOverrides ?? {},
                ignoredTables,
            });
            const simulatedExpenseItems: SimulatedExpenseItem[] = (simulatedExpensesByMonth.get(monthKey) ?? []).map((expense) => ({
                ...expense,
                isDisabled: isSimulatedExpenseDisabled(disabledSimulatedExpenseIds, expense.id, monthKey),
            }));
            const goalItems = goalItemsByMonth.get(monthKey) ?? [];
            const budgetExpenseItems = (params.budgetItemsByMonth?.get(monthKey) ?? []).map((item) => ({
                ...item,
                amount: remainingBudgetAmount(item.amount, params.budgetSpendingByMonth?.get(monthKey)?.get(item.budgetId) ?? [], countedInheritedItems(reality.inheritedItems, ignoredTables)),
            }));
            const simulatedIncomeItems: SimulatedIncomeItem[] = (simulatedIncomesByMonth.get(monthKey) ?? []).map((income) => ({
                id: income.id,
                label: income.description.trim() || "Receita simulada",
                amount: income.amount,
                iconName: null,
                source: "simulated_income",
                isDisabled: disabledSimulatedIncomeIds.has(income.id),
            }));
            const legacyRevenueOverride = revenueOverridesByMonth.get(monthKey);

            if (legacyRevenueOverride) {
                const legacyDelta = roundToCents(legacyRevenueOverride.amount - reality.originalIncome);
                if (Math.abs(legacyDelta) > 0.009) {
                    simulatedIncomeItems.push({
                        id: `legacy-override:${monthKey}`,
                        label: "Ajuste legado de receita",
                        amount: legacyDelta,
                        iconName: null,
                        source: "legacy_override",
                        isDisabled: false,
                        overrideMonthKey: monthKey,
                    });
                }
            }

            const countsSimulations = !ignoredTables.has("simulations");
            const simulatedIncome = countsSimulations ? sumAmounts(simulatedIncomeItems.filter((item) => !item.isDisabled)) : 0;
            const simulatedExpenses = roundToCents(
                (countsSimulations ? sumAmounts(simulatedExpenseItems.filter((item) => !item.isDisabled)) : 0) +
                    (ignoredTables.has("goals") ? 0 : sumAmounts(goalItems.filter((item) => !item.isDisabled))) +
                    (ignoredTables.has("budgets") ? 0 : sumAmounts(budgetExpenseItems)),
            );
            const currentIncome = roundToCents(reality.activeIncome + simulatedIncome);
            const originalMonthBalance = roundToCents(reality.originalIncome - reality.inheritedExpenses);
            const currentMonthBalance = roundToCents(currentIncome - reality.activeInheritedExpenses - simulatedExpenses);

            originalAccumulated = roundToCents(originalAccumulated + originalMonthBalance);
            currentAccumulated = roundToCents(currentAccumulated + currentMonthBalance);

            return {
                ...reality,
                ignoredTables,
                monthKey,
                monthLabel: formatMonthLabel(monthKey),
                shortMonthLabel: formatMonthLabel(monthKey, "MMMM"),
                year: formatMonthLabel(monthKey, "yyyy"),
                isCurrentMonth: monthKey === currentMonth,
                openingMonthBalance,
                simulatedIncome,
                simulatedIncomeItems,
                currentIncome,
                simulatedExpenses,
                simulatedExpenseItems,
                goalItems,
                budgetExpenseItems,
                originalMonthBalance,
                currentMonthBalance,
                originalAccumulated,
                currentAccumulated,
            };
        }),
    };
}

/**
 * Linhas de metas nas projeções, por mês:
 * - "previsto": a parcela mensal até o mês alvo menos o que já foi guardado naquele mês (desligado por padrão);
 * - "guardado": o que foi reservado (ou devolvido) na meta naquele mês, ligado por padrão. Só movimentos
 *   em carteiras do Planejamento: a linha separa do livre o que já está guardado.
 * `toggledIds` inverte o padrão de cada linha.
 */
export function buildGoalProjectionItems(params: {
    goals: WishItem[];
    goalBalances: Map<string, number>;
    transactions: Transaction[];
    walletIds: Set<string>;
    toggledIds: Set<string>;
    currentMonth: string;
}): Map<string, GoalProjectionItem[]> {
    const byMonth = new Map<string, GoalProjectionItem[]>();
    const push = (goal: WishItem, kind: GoalProjectionItem["kind"], monthKey: string, amount: number) => {
        const id = `goal-${kind}:${goal.id}:${monthKey}`;
        const toggled = params.toggledIds.has(id);
        const items = byMonth.get(monthKey) ?? [];
        items.push({ id, wishItemId: goal.id, kind, label: goal.description.trim() || "Meta", amount: roundToCents(amount), isDisabled: kind === "expected" ? !toggled : toggled });
        byMonth.set(monthKey, items);
    };

    for (const goal of params.goals) {
        // A parcela vem do saldo no início do mês atual, para o que já foi guardado neste mês
        // abater só a parcela do mês (e não ser redistribuído por todos os meses).
        const movedByMonth = new Map<string, number>();
        for (const movement of goal.movements) {
            const monthKey = movement.date.slice(0, 7);
            if (monthKey >= params.currentMonth) movedByMonth.set(monthKey, (movedByMonth.get(monthKey) ?? 0) + movement.amount);
        }
        const movedSinceMonthStart = [...movedByMonth.values()].reduce((sum, amount) => sum + amount, 0);
        const monthly = monthlyNeeded(goal, (params.goalBalances.get(goal.id) ?? 0) - movedSinceMonthStart, params.currentMonth);
        if (goal.targetMonth && monthly && monthly > 0) {
            const firstMonth = firstSavingMonth(goal, params.currentMonth);
            const months = Math.max(1, (getMonthOffset(firstMonth, goal.targetMonth) ?? 0) + 1);
            for (let index = 0; index < months; index += 1) {
                const monthKey = shiftMonth(firstMonth, index);
                const remaining = monthly - Math.max(0, movedByMonth.get(monthKey) ?? 0);
                if (remaining >= 0.01) push(goal, "expected", monthKey, remaining);
            }
        }

        const savedByMonth = new Map<string, number>();
        for (const movement of goal.movements) {
            if (!params.walletIds.has(movement.walletId)) continue;
            const monthKey = movement.date.slice(0, 7);
            savedByMonth.set(monthKey, (savedByMonth.get(monthKey) ?? 0) + movement.amount);
        }
        savedByMonth.forEach((amount, monthKey) => {
            if (Math.abs(amount) >= 0.01) push(goal, "saved", monthKey, amount);
        });
    }
    return byMonth;
}

/**
 * O que resta do teto de um orçamento no mês: o teto menos as despesas dele que estão ativas no
 * Planejamento (a própria despesa, ou a fatura do cartão em que ela caiu). Nunca negativo.
 */
export function remainingBudgetAmount(cap: number, spending: Transaction[], inheritedItems: InheritedExpenseItem[]): number {
    return roundToCents(Math.max(0, cap - countedBudgetSpent(spending, inheritedItems)));
}

/** Quanto do orçamento já está na conta do mês por outras linhas do Planejamento. */
export function countedBudgetSpent(spending: Transaction[], inheritedItems: InheritedExpenseItem[]): number {
    const activeTransactionIds = new Set(inheritedItems.filter((item) => !item.isDisabled && item.transactionId).map((item) => item.transactionId));
    const activeInvoiceIds = new Set(inheritedItems.filter((item) => !item.isDisabled && item.invoiceId).map((item) => item.invoiceId));
    const spent = spending
        .filter((transaction) => activeTransactionIds.has(transaction.id) || (!!transaction.invoiceId && activeInvoiceIds.has(transaction.invoiceId)))
        .reduce((sum, transaction) => sum + countedValue(transaction), 0);
    return roundToCents(spent);
}

/** Metas que o Planejamento considera: ativas e não concluídas. */
export function isPlannableGoal(item: WishItem): boolean {
    return item.isActive && item.status === "active";
}

export function mergePlanningUpdate(planning: PlanningState, update: Partial<PlanningState>): PlanningState {
    return {
        simulatedExpenses: update.simulatedExpenses ?? planning.simulatedExpenses,
        simulatedIncomes: update.simulatedIncomes ?? planning.simulatedIncomes,
        revenueOverrides: update.revenueOverrides ?? planning.revenueOverrides,
        budgets: update.budgets ?? planning.budgets ?? [],
        disabledInheritedExpenseIds: update.disabledInheritedExpenseIds ?? planning.disabledInheritedExpenseIds ?? [],
        disabledIncomeIds: update.disabledIncomeIds ?? planning.disabledIncomeIds ?? [],
        disabledSimulatedExpenseIds: update.disabledSimulatedExpenseIds ?? planning.disabledSimulatedExpenseIds ?? [],
        disabledSimulatedIncomeIds: update.disabledSimulatedIncomeIds ?? planning.disabledSimulatedIncomeIds ?? [],
        ignoredPlanningTables: update.ignoredPlanningTables ?? planning.ignoredPlanningTables ?? [],
        toggledGoalProjectionIds: update.toggledGoalProjectionIds ?? planning.toggledGoalProjectionIds ?? [],
        simulatedBudgetMonths: update.simulatedBudgetMonths ?? planning.simulatedBudgetMonths ?? [],
        invoiceMonthOverrides: update.invoiceMonthOverrides ?? planning.invoiceMonthOverrides ?? {},
        timelineSelectedWalletIds: update.timelineSelectedWalletIds ?? planning.timelineSelectedWalletIds ?? [],
        timelineSelectedCreditCardIds: update.timelineSelectedCreditCardIds ?? planning.timelineSelectedCreditCardIds ?? [],
        timelineCompareMode: update.timelineCompareMode ?? planning.timelineCompareMode ?? true,
        timelineHorizontalMode: update.timelineHorizontalMode ?? planning.timelineHorizontalMode ?? false,
        timelineMonthCount: update.timelineMonthCount ?? planning.timelineMonthCount ?? DEFAULT_TIMELINE_MONTHS,
        reportsSelectedWalletIds: update.reportsSelectedWalletIds ?? planning.reportsSelectedWalletIds ?? [],
        reportsSelectedCreditCardIds: update.reportsSelectedCreditCardIds ?? planning.reportsSelectedCreditCardIds ?? [],
        reportsPeriod: update.reportsPeriod ?? planning.reportsPeriod,
    };
}
