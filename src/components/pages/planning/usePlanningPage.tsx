import { monthPeriod } from "../../../context/finance/recurrence/period";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
    type PlanningSimulatedExpense,
    type PlanningSimulatedIncome,
    useFinanceActions,
    useFinanceBeneficiaries,
    useFinanceCategories,
    useFinanceCreditCardInvoices,
    useFinanceCreditCards,
    useFinanceLedgerEntries,
    useFinanceTags,
    useFinanceTransactionGroups,
    useFinancePlanning,
    useFinanceTransactions,
    useFinanceWallets,
    useFinanceWishItems,
    useFinanceGoalBalances,
} from "../../../context/FinanceContext";
import { getMonthKeyFromDateValue } from "../../../context/financeTypes";
import { useModal } from "../../../context/ModalContext";
import { usePage } from "../../../context/PageContext";
import { AddCardSpending } from "../../modal/AddCardSpending";
import { AddTransactionModal } from "../../modal/AddTransaction";
import { AddTransferModal } from "../../modal/AddTransferModal";
import { AddWishItem } from "../../modal/AddWishItem";
import { PlanningInvoiceMonthModal } from "../../modal/PlanningInvoiceMonthModal";
import { PlanningSimulationModal, type PlanningSimulationModalDraft } from "../../modal/PlanningSimulationModal";
import { buildBudgetRuleOptions, createBudgetRuleResolver, getBudgetDisplayName } from "../budgets/budgetRuleOptions";
import { DEFAULT_TIMELINE_MONTHS, type BudgetProjectionItem, type InheritedExpenseItem, type MonthProjection, type SimulatedExpenseItem, type SimulatedIncomeItem } from "./planningTimelineTypes";
import { buildBudgetSpendingByMonth } from "../budgets/budgetUtils";
import { buildTimelineProjection, getCurrentMonthKey, mergePlanningUpdate, parseCurrencyInput, clampPlanningMonthKey, resolvePlanningMonthKey } from "./planningTimelineUtils";
import {
    getAllCreditCardIds,
    getAllWalletIds,
    getScopedCreditCardInvoices,
    getScopedCreditCardsByIds,
    getScopedLedgerEntries,
    getScopedTransactions,
    getScopedWallets,
    resolveSelectedIds,
} from "./planningWalletScope";
import { buildCardColumn, buildPlanningBoard, type PlanningBoardBudget, type PlanningBoardExtras, type PlanningRowTarget } from "./planningBoard";
import { getCreditCardInvoiceOpenAmount } from "../../../context/finance/invoiceStatus";
import type { PlanningMonthListItem } from "./PlanningMonthList";
import { toTableMonthKey, toggleSimulatedExpenseKey, withoutSimulatedExpense, type PlanningTableId } from "./planningTables";
import type { PlanningRowMenuHandlers } from "./usePlanningRowMenu";

const TIMELINE_PAST_MONTHS = 3;

function toInstallmentField(installmentCount: number | null): Pick<PlanningSimulatedExpense, "installmentCount"> {
    return installmentCount ? { installmentCount } : {};
}

function toBudgetMonthKey(monthKey: string, budgetId: string): string {
    return `${monthKey}:${budgetId}`;
}

// State and actions of the planning page, shared by the desktop and mobile layouts.
export function usePlanningPage() {
    const wallets = useFinanceWallets();
    const creditCards = useFinanceCreditCards();
    const ledgerEntries = useFinanceLedgerEntries();
    const wishItems = useFinanceWishItems();
    const goalBalanceById = useFinanceGoalBalances();
    const goalBalances = useMemo(() => new Map([...goalBalanceById].map(([id, balance]) => [id, balance.balance])), [goalBalanceById]);
    const planning = useFinancePlanning();
    const categories = useFinanceCategories();
    const groups = useFinanceTransactionGroups();
    const tags = useFinanceTags();
    const beneficiaries = useFinanceBeneficiaries();
    const { updatePlanningState } = useFinanceActions();
    const { openModal } = useModal();
    const { goToPage } = usePage();
    const [searchParams] = useSearchParams();
    const currentMonthKey = getCurrentMonthKey();
    const requestedMonthKey = searchParams.get("month");

    const resolvedRequestedMonthKey = requestedMonthKey ? resolvePlanningMonthKey(requestedMonthKey, currentMonthKey) : null;
    const [selectedMonthKey, setSelectedMonthKey] = useState(() => resolvedRequestedMonthKey ?? currentMonthKey);

    const walletIds = useMemo(() => getAllWalletIds(wallets), [wallets]);
    const creditCardIds = useMemo(() => getAllCreditCardIds(creditCards), [creditCards]);
    const timelineSelectedWalletIds = useMemo(() => resolveSelectedIds(walletIds, planning.timelineSelectedWalletIds ?? []), [planning.timelineSelectedWalletIds, walletIds]);
    const timelineSelectedCreditCardIds = useMemo(
        () => resolveSelectedIds(creditCardIds, planning.timelineSelectedCreditCardIds ?? []),
        [creditCardIds, planning.timelineSelectedCreditCardIds],
    );
    const timelineMonthCount = planning.timelineMonthCount ?? DEFAULT_TIMELINE_MONTHS;
    const timelinePeriod = monthPeriod(currentMonthKey, TIMELINE_PAST_MONTHS, timelineMonthCount - 1);
    const selectedPeriod = monthPeriod(selectedMonthKey, 2);
    const projectionPeriod = {
        startDate: [timelinePeriod.startDate, selectedPeriod.startDate].sort()[0],
        endDate: [timelinePeriod.endDate, selectedPeriod.endDate].sort().reverse()[0],
    };
    const transactions = useFinanceTransactions(projectionPeriod);
    const creditCardInvoices = useFinanceCreditCardInvoices(projectionPeriod);
    const scopedWallets = useMemo(() => getScopedWallets(wallets, timelineSelectedWalletIds), [timelineSelectedWalletIds, wallets]);
    const scopedCreditCards = useMemo(() => getScopedCreditCardsByIds(creditCards, timelineSelectedCreditCardIds), [creditCards, timelineSelectedCreditCardIds]);
    const scopedCreditCardInvoices = useMemo(() => getScopedCreditCardInvoices(creditCardInvoices, scopedCreditCards), [creditCardInvoices, scopedCreditCards]);
    const scopedLedgerEntries = useMemo(() => getScopedLedgerEntries(ledgerEntries, timelineSelectedWalletIds), [ledgerEntries, timelineSelectedWalletIds]);
    const scopedTransactions = useMemo(
        () => getScopedTransactions(transactions, timelineSelectedWalletIds, scopedCreditCards, timelineSelectedWalletIds.length === walletIds.length),
        [scopedCreditCards, timelineSelectedWalletIds, transactions, walletIds.length],
    );

    useEffect(() => {
        if (resolvedRequestedMonthKey) {
            setSelectedMonthKey(resolvedRequestedMonthKey);
        }
    }, [resolvedRequestedMonthKey]);

    const simulatedBudgetMonths = useMemo(() => new Set(planning.simulatedBudgetMonths ?? []), [planning.simulatedBudgetMonths]);
    // O teto do orçamento entra como despesa simulada do mês, menos as despesas dele já ativas no mês.
    const budgetItems = useMemo(() => {
        const { labelOf, visualOfBudget } = createBudgetRuleResolver(buildBudgetRuleOptions({ categories, groups, tags, beneficiaries, wallets, creditCards }));
        return (planning.budgets ?? [])
            .map((budget): BudgetProjectionItem & ReturnType<typeof visualOfBudget> => ({ budgetId: budget.id, label: getBudgetDisplayName(budget, labelOf), amount: budget.amount, ...visualOfBudget(budget) }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [beneficiaries, categories, creditCards, groups, planning.budgets, tags, wallets]);
    const budgetSpendingByMonth = useMemo(
        () => buildBudgetSpendingByMonth({ budgets: planning.budgets ?? [], categories, groups, transactions: scopedTransactions, creditCardInvoices: scopedCreditCardInvoices }),
        [categories, groups, planning.budgets, scopedCreditCardInvoices, scopedTransactions],
    );
    const activeBudgetItemsByMonth = useMemo(
        () =>
            new Map(
                Array.from(simulatedBudgetMonths, (key) => key.split(":")[0]).map((monthKey) => [
                    monthKey,
                    budgetItems.filter((item) => simulatedBudgetMonths.has(toBudgetMonthKey(monthKey, item.budgetId))),
                ]),
            ),
        [budgetItems, simulatedBudgetMonths],
    );

    const projection = useMemo(
        () =>
            buildTimelineProjection({
                wallets: scopedWallets,
                creditCards: scopedCreditCards,
                creditCardInvoices: scopedCreditCardInvoices,
                transactions: scopedTransactions,
                ledgerEntries: scopedLedgerEntries,
                wishItems,
                goalBalances,
                planning,
                monthsToShow: timelineMonthCount,
                pastMonthsToShow: TIMELINE_PAST_MONTHS,
                pinnedMonthKey: selectedMonthKey,
                budgetItemsByMonth: activeBudgetItemsByMonth,
                budgetSpendingByMonth,
            }),
        [activeBudgetItemsByMonth, budgetSpendingByMonth, planning, scopedCreditCardInvoices, scopedCreditCards, scopedLedgerEntries, scopedTransactions, scopedWallets, selectedMonthKey, timelineMonthCount, wishItems, goalBalances],
    );

    const currentMonth = projection.months.find((month) => month.isCurrentMonth) ?? projection.months[0] ?? null;
    const selectedMonth = projection.months.find((month) => month.monthKey === selectedMonthKey) ?? currentMonth;
    const boardExtras = useMemo((): PlanningBoardExtras => {
        const groupById = new Map(groups.map((group) => [group.id, group]));
        const installmentsByTransactionId = new Map<string, { done: number; total: number }>();
        for (const transaction of scopedTransactions) {
            const total = groupById.get(transaction.groupId)?.installmentCount;
            if (transaction.installmentNumber && total && total > 1) installmentsByTransactionId.set(transaction.id, { done: transaction.installmentNumber, total });
        }
        const goalPercentById = new Map(
            wishItems.filter((goal) => goal.value > 0).map((goal) => [goal.id, Math.min(100, Math.max(0, Math.round(((goalBalances.get(goal.id) ?? 0) / goal.value) * 100)))]),
        );
        const usedPercentByCardId = new Map(
            scopedCreditCards.map((card) => {
                const used = scopedCreditCardInvoices.filter((invoice) => invoice.creditCardId === card.id).reduce((sum, invoice) => sum + getCreditCardInvoiceOpenAmount(invoice), 0);
                return [card.id, card.limit > 0 ? Math.min(100, Math.round((used / card.limit) * 100)) : null];
            }),
        );
        const cardByInvoiceId = new Map(scopedCreditCardInvoices.map((invoice) => [invoice.id, { usedPercent: usedPercentByCardId.get(invoice.creditCardId) ?? null }]));
        const walletNameById = new Map(wallets.map((wallet) => [wallet.id, wallet.name]));
        const routeByTransactionId = new Map(
            scopedTransactions
                .filter((transaction) => transaction.type === "transfer")
                .map((transaction) => [transaction.id, [walletNameById.get(transaction.inWallet), transaction.destinationWalletId ? walletNameById.get(transaction.destinationWalletId) : undefined].filter(Boolean).join(" → ")]),
        );
        return { installmentsByTransactionId, goalPercentById, routeByTransactionId, cardByInvoiceId };
    }, [goalBalances, groups, scopedCreditCardInvoices, scopedCreditCards, scopedTransactions, wishItems, wallets]);

    const { board, cardColumn } = useMemo(() => {
        if (!selectedMonth) return { board: null, cardColumn: null };
        const budgets = budgetItems.map(
            (item): PlanningBoardBudget => ({
                budgetId: item.budgetId,
                label: item.label,
                cap: item.amount,
                iconName: item.iconName,
                color: item.color,
                active: simulatedBudgetMonths.has(toBudgetMonthKey(selectedMonth.monthKey, item.budgetId)),
                spending: budgetSpendingByMonth.get(selectedMonth.monthKey)?.get(item.budgetId) ?? [],
            }),
        );
        const board = buildPlanningBoard(selectedMonth, budgets, boardExtras);
        const card = timelineSelectedCreditCardIds.length === 1 ? scopedCreditCards[0] : undefined;
        const cardColumn =
            card && board.invoice
                ? buildCardColumn({ month: selectedMonth, invoiceTable: board.invoice, card, invoices: scopedCreditCardInvoices, invoiceMonthOverrides: planning.invoiceMonthOverrides ?? {}, transactions: scopedTransactions, budgets, extras: boardExtras })
                : null;
        return { board, cardColumn };
    }, [boardExtras, budgetItems, budgetSpendingByMonth, planning.invoiceMonthOverrides, scopedCreditCardInvoices, scopedCreditCards, scopedTransactions, selectedMonth, simulatedBudgetMonths, timelineSelectedCreditCardIds]);

    const monthList = projection.months.map((month): PlanningMonthListItem => {
        const end = month.currentAccumulated;
        const balance = month.currentMonthBalance;
        return {
            monthKey: month.monthKey,
            name: month.shortMonthLabel,
            year: month.year,
            period: month.isCurrentMonth ? "current" : month.monthKey < currentMonthKey ? "past" : "future",
            start: end - balance,
            income: month.currentIncome,
            outflow: month.currentIncome - balance,
            balance,
            end,
        };
    });

    const commitExpenseDraft = async (monthKey: string, draft: Pick<PlanningSimulationModalDraft, "description" | "amountInput" | "installmentCount">) => {
        const amount = parseCurrencyInput(draft.amountInput);
        if (amount <= 0) {
            throw new Error("Informe um valor maior que zero para salvar o gasto.");
        }

        const expense: PlanningSimulatedExpense = {
            id: `planning-expense-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
            monthKey,
            description: draft.description.trim() || "Gasto simulado",
            amount,
            ...toInstallmentField(draft.installmentCount),
            createdAt: new Date().toISOString(),
        };

        await updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedExpenses: [...planning.simulatedExpenses, expense],
            }),
        );
    };

    const commitIncomeDraft = async (monthKey: string, draft: { description: string; amountInput: string }) => {
        const amount = parseCurrencyInput(draft.amountInput);
        if (amount <= 0) {
            throw new Error("Informe um valor maior que zero para salvar a receita.");
        }

        const income: PlanningSimulatedIncome = {
            id: `planning-income-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
            monthKey,
            description: draft.description.trim() || "Receita simulada",
            amount,
            createdAt: new Date().toISOString(),
        };

        await updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedIncomes: [...planning.simulatedIncomes, income],
            }),
        );
    };

    const handleDeleteExpense = (expenseId: string) => {
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedExpenses: planning.simulatedExpenses.filter((expense) => expense.id !== expenseId),
                disabledSimulatedExpenseIds: withoutSimulatedExpense(planning.disabledSimulatedExpenseIds ?? [], expenseId),
            }),
        );
    };

    const handleDeleteIncome = (income: SimulatedIncomeItem) => {
        if (income.source === "legacy_override" && income.overrideMonthKey) {
            void updatePlanningState(
                mergePlanningUpdate(planning, {
                    revenueOverrides: planning.revenueOverrides.filter((override) => override.monthKey !== income.overrideMonthKey),
                }),
            );
            return;
        }

        void updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedIncomes: planning.simulatedIncomes.filter((item) => item.id !== income.id),
                disabledSimulatedIncomeIds: (planning.disabledSimulatedIncomeIds ?? []).filter((id) => id !== income.id),
            }),
        );
    };

    // Parcelas compartilham o id: o desligamento vale só para o mês da linha.
    const handleToggleSimulatedExpense = (item: SimulatedExpenseItem) => {
        const stored = planning.simulatedExpenses.find((expense) => expense.id === item.id) ?? item;
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                disabledSimulatedExpenseIds: toggleSimulatedExpenseKey(planning.disabledSimulatedExpenseIds ?? [], stored, item.monthKey),
            }),
        );
    };

    const handleToggleSimulatedIncome = (income: SimulatedIncomeItem) => {
        if (income.source !== "simulated_income") {
            return;
        }

        const disabledIds = new Set(planning.disabledSimulatedIncomeIds ?? []);
        if (disabledIds.has(income.id)) {
            disabledIds.delete(income.id);
        } else {
            disabledIds.add(income.id);
        }

        void updatePlanningState(
            mergePlanningUpdate(planning, {
                disabledSimulatedIncomeIds: Array.from(disabledIds),
            }),
        );
    };

    const handleToggleIncome = (incomeId: string) => {
        const disabledIds = new Set(planning.disabledIncomeIds ?? []);
        if (disabledIds.has(incomeId)) {
            disabledIds.delete(incomeId);
        } else {
            disabledIds.add(incomeId);
        }

        void updatePlanningState(
            mergePlanningUpdate(planning, {
                disabledIncomeIds: Array.from(disabledIds),
            }),
        );
    };

    const handleToggleInheritedExpense = (expenseId: string) => {
        const disabledIds = new Set(planning.disabledInheritedExpenseIds ?? []);
        if (disabledIds.has(expenseId)) {
            disabledIds.delete(expenseId);
        } else {
            disabledIds.add(expenseId);
        }

        void updatePlanningState(
            mergePlanningUpdate(planning, {
                disabledInheritedExpenseIds: Array.from(disabledIds),
            }),
        );
    };

    /** `monthKey` nulo (ou igual ao vencimento) devolve a fatura ao mês original. */
    const setInvoiceMonthOverride = (invoiceId: string, monthKey: string | null) => {
        const { [invoiceId]: _previous, ...overrides } = planning.invoiceMonthOverrides ?? {};
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                invoiceMonthOverrides: monthKey ? { ...overrides, [invoiceId]: monthKey } : overrides,
            }),
        );
    };

    const openInvoiceMonthModal = (item: InheritedExpenseItem) => {
        const { invoiceId, dueMonthKey } = item;
        if (!invoiceId || !dueMonthKey || !selectedMonth) {
            return;
        }

        openModal(
            <PlanningInvoiceMonthModal
                label={item.label}
                amount={item.amount}
                dueMonthKey={dueMonthKey}
                chargeMonthKey={item.movedToMonthKey ?? selectedMonth.monthKey}
                onSubmit={(monthKey) => setInvoiceMonthOverride(invoiceId, monthKey === dueMonthKey ? null : monthKey)}
            />,
        );
    };

    const handleToggleBudgetSimulation = (budgetId: string) => {
        if (!selectedMonth) {
            return;
        }
        const key = toBudgetMonthKey(selectedMonth.monthKey, budgetId);
        const current = planning.simulatedBudgetMonths ?? [];
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedBudgetMonths: current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
            }),
        );
    };

    /** Liga/desliga uma linha de meta nas projeções (inverte o padrão dela). */
    const handleToggleGoalProjection = (itemId: string) => {
        const toggledIds = new Set(planning.toggledGoalProjectionIds ?? []);
        if (toggledIds.has(itemId)) toggledIds.delete(itemId);
        else toggledIds.add(itemId);
        void updatePlanningState(mergePlanningUpdate(planning, { toggledGoalProjectionIds: Array.from(toggledIds) }));
    };

    const commitEditedIncome = async (income: SimulatedIncomeItem, draft: PlanningSimulationModalDraft) => {
        if (income.source !== "simulated_income") {
            return;
        }

        const existingIncome = planning.simulatedIncomes.find((item) => item.id === income.id);
        if (!existingIncome) {
            throw new Error("Receita simulada não encontrada.");
        }

        const amount = parseCurrencyInput(draft.amountInput);
        if (amount <= 0) {
            throw new Error("Informe um valor maior que zero para salvar a receita.");
        }

        const baseProjection = {
            monthKey: draft.monthKey,
            description: draft.description.trim() || (draft.tone === "income" ? "Receita simulada" : "Gasto simulado"),
            amount,
            createdAt: existingIncome.createdAt,
        };

        if (draft.tone === "income") {
            await updatePlanningState(
                mergePlanningUpdate(planning, {
                    simulatedIncomes: planning.simulatedIncomes.map((item) => (item.id === existingIncome.id ? { ...baseProjection, id: existingIncome.id } : item)),
                }),
            );
            return;
        }

        await updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedIncomes: planning.simulatedIncomes.filter((item) => item.id !== existingIncome.id),
                simulatedExpenses: [
                    ...planning.simulatedExpenses,
                    {
                        ...baseProjection,
                        ...toInstallmentField(draft.installmentCount),
                        id: `planning-expense-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
                    },
                ],
                disabledSimulatedIncomeIds: (planning.disabledSimulatedIncomeIds ?? []).filter((id) => id !== existingIncome.id),
            }),
        );
    };

    const commitEditedExpense = async (expense: SimulatedExpenseItem, draft: PlanningSimulationModalDraft) => {
        const amount = parseCurrencyInput(draft.amountInput);
        if (amount <= 0) {
            throw new Error("Informe um valor maior que zero para salvar o gasto.");
        }

        const baseProjection = {
            monthKey: draft.monthKey,
            description: draft.description.trim() || (draft.tone === "income" ? "Receita simulada" : "Gasto simulado"),
            amount,
            createdAt: expense.createdAt,
        };

        if (draft.tone === "expense") {
            await updatePlanningState(
                mergePlanningUpdate(planning, {
                    simulatedExpenses: planning.simulatedExpenses.map((item) =>
                        item.id === expense.id ? { ...baseProjection, ...toInstallmentField(draft.installmentCount), id: expense.id } : item,
                    ),
                }),
            );
            return;
        }

        await updatePlanningState(
            mergePlanningUpdate(planning, {
                simulatedExpenses: planning.simulatedExpenses.filter((item) => item.id !== expense.id),
                simulatedIncomes: [
                    ...planning.simulatedIncomes,
                    {
                        ...baseProjection,
                        id: `planning-income-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
                    },
                ],
                disabledSimulatedExpenseIds: withoutSimulatedExpense(planning.disabledSimulatedExpenseIds ?? [], expense.id),
            }),
        );
    };

    const handleSubmitSimulation = async (draft: PlanningSimulationModalDraft) => {
        if (draft.tone === "income") {
            await commitIncomeDraft(draft.monthKey, draft);
            return;
        }

        await commitExpenseDraft(draft.monthKey, draft);
    };

    const openSimulationModal = (month: MonthProjection, tone: "income" | "expense") => {
        openModal(<PlanningSimulationModal tone={tone} monthKey={month.monthKey} onSubmit={handleSubmitSimulation} />);
    };

    const openIncomeEditModal = (income: SimulatedIncomeItem) => {
        if (income.source !== "simulated_income") {
            return;
        }

        const existingIncome = planning.simulatedIncomes.find((item) => item.id === income.id);
        if (!existingIncome) {
            return;
        }

        openModal(
            <PlanningSimulationModal
                title="Editar projeção"
                tone="income"
                monthKey={existingIncome.monthKey}
                initialValues={{
                    description: existingIncome.description,
                    amount: existingIncome.amount,
                    monthKey: existingIncome.monthKey,
                    tone: "income",
                }}
                onSubmit={(draft) => commitEditedIncome(income, draft)}
            />,
        );
    };

    const openExpenseEditModal = (expense: SimulatedExpenseItem) => {
        // Parcelas exibidas na timeline trazem mês/valor da parcela; a edição usa o total e o mês inicial salvos.
        const storedExpense = planning.simulatedExpenses.find((item) => item.id === expense.id) ?? expense;
        openModal(
            <PlanningSimulationModal
                title="Editar projeção"
                tone="expense"
                monthKey={storedExpense.monthKey}
                initialValues={{
                    description: storedExpense.description,
                    amount: storedExpense.amount,
                    monthKey: storedExpense.monthKey,
                    tone: "expense",
                    installmentCount: storedExpense.installmentCount,
                }}
                onSubmit={(draft) => commitEditedExpense(expense, draft)}
            />,
        );
    };

    const openWishlistItemOnWishlistPage = (wishItemId: string) => {
        goToPage("goals");
        window.setTimeout(() => {
            openModal(<AddWishItem mode="edit" wishItemId={wishItemId} />);
        }, 0);
    };

    const openTransactionOnTransactionsPage = (transactionId: string) => {
        const transaction = transactions.find((item) => item.id === transactionId);
        if (!transaction) {
            return;
        }

        goToPage("transactions", {
            page: "transactions",
            tab: transaction.type,
            selectedMonth: getMonthKeyFromDateValue(transaction.date),
            targetTransactionId: transaction.id,
        });
    };

    const openInvoiceOnStatementPage = (invoiceId: string) => {
        const invoice = creditCardInvoices.find((item) => item.id === invoiceId);
        if (!invoice) {
            return;
        }

        goToPage("statement", {
            page: "statement",
            selectedCardId: invoice.creditCardId,
            selectedMonth: getMonthKeyFromDateValue(invoice.dueDate),
        });
    };

    const handleToggleTable = (table: PlanningTableId) => {
        if (!selectedMonth) {
            return;
        }
        const key = toTableMonthKey(selectedMonth.monthKey, table);
        const current = planning.ignoredPlanningTables ?? [];
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                ignoredPlanningTables: current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
            }),
        );
    };

    const handleToggleRow = (target: PlanningRowTarget) => {
        switch (target.itemType) {
            case "income":
                if (target.variant === "normal") handleToggleIncome(target.item.id);
                else handleToggleSimulatedIncome(target.item);
                return;
            case "expense":
                if (target.variant === "normal") handleToggleInheritedExpense(target.item.id);
                else handleToggleSimulatedExpense(target.item);
                return;
            case "wishlist":
                handleToggleGoalProjection(target.item.id);
                return;
            case "budget":
                handleToggleBudgetSimulation(target.budgetId);
        }
    };

    const handleAddToTable = (table: PlanningTableId) => {
        if (table === "budgets") goToPage("budgets");
        else if (table === "goals") openModal(<AddWishItem />);
        else if (table === "invoice") openModal(<AddCardSpending />);
        else if (table === "simulations") {
            if (selectedMonth) openSimulationModal(selectedMonth, "expense");
        } else if (table === "transfers") openModal(<AddTransferModal />);
        else openModal(<AddTransactionModal type={table === "income" ? "income" : "spending"} />);
    };

    const rowMenuHandlers: PlanningRowMenuHandlers = {
        onToggle: handleToggleRow,
        onDeleteExpense: handleDeleteExpense,
        onDeleteIncome: handleDeleteIncome,
        onEditExpense: openExpenseEditModal,
        onEditIncome: openIncomeEditModal,
        onEditWishlistItem: openWishlistItemOnWishlistPage,
        onOpenTransaction: openTransactionOnTransactionsPage,
        onOpenInvoice: openInvoiceOnStatementPage,
        onMoveInvoice: openInvoiceMonthModal,
        onRestoreInvoiceMonth: (invoiceId) => setInvoiceMonthOverride(invoiceId, null),
    };

    const handleTimelineWalletIdsChange = (walletIds: string[]) => {
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                timelineSelectedWalletIds: walletIds,
            }),
        );
    };

    const handleTimelineCreditCardIdsChange = (creditCardIds: string[]) => {
        void updatePlanningState(
            mergePlanningUpdate(planning, {
                timelineSelectedCreditCardIds: creditCardIds,
            }),
        );
    };

    const handleTimelineMonthCountChange = (monthCount: number) => {
        if (monthCount !== 3 && monthCount !== 6 && monthCount !== 9 && monthCount !== 12) {
            return;
        }

        void updatePlanningState(
            mergePlanningUpdate(planning, {
                timelineMonthCount: monthCount,
            }),
        );
    };

    return {
        timelineMonthCount,
        wallets,
        creditCards,
        timelineSelectedWalletIds,
        timelineSelectedCreditCardIds,
        handleTimelineCreditCardIdsChange,
        handleTimelineWalletIdsChange,
        handleTimelineMonthCountChange,
        selectedMonth,
        monthList,
        board,
        cardColumn,
        rowMenuHandlers,
        handleSelectMonth: (monthKey: string) => setSelectedMonthKey(clampPlanningMonthKey(monthKey, currentMonthKey, TIMELINE_PAST_MONTHS)),
        handleToggleTable,
        handleAddToTable,
    };
}
