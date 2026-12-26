import { countedValue } from "../../../context/finance/teamExpense";
import { format } from "date-fns";
import { useMemo } from "react";
import {
    useFinanceCreditCardInvoices,
    useFinanceGoalBalances,
    useFinanceGoalSettings,
    useFinanceSummary,
    useFinanceTransactions,
    useFinanceWallets,
    useFinanceWishItems,
} from "../../../context/FinanceContext";
import { headerBalanceExcludingGoals } from "../../../context/finance/goals/goalDeductionNotices";
import { getMonthKeyFromDateValue } from "../../../context/financeTypes";
import { getLocalTodayDate } from "../../../lib/localDate";
import { transactionSettlementDate } from "../../../lib/transactionSettlementDate";

export interface HeaderAmounts {
    balance: number;
    receitas: number;
    despesas: number;
    pendingInvoices: number;
}

export function useHeaderAmounts(): HeaderAmounts {
    const summary = useFinanceSummary();
    const creditCardInvoices = useFinanceCreditCardInvoices();
    const transactions = useFinanceTransactions();
    const wallets = useFinanceWallets();
    const goals = useFinanceWishItems();
    const goalBalances = useFinanceGoalBalances();
    const { headerBalanceMode } = useFinanceGoalSettings();

    const pendingInvoicesAmount = useMemo(
        () =>
            Number(
                creditCardInvoices
                    .reduce((sum, invoice) => {
                        const openAmount = Math.max(0, invoice.totalAmount - invoice.paidAmount);
                        return sum + openAmount;
                    }, 0)
                    .toFixed(2),
            ),
        [creditCardInvoices],
    );

    const walletInclusionById = useMemo(() => new Map(wallets.map((wallet) => [wallet.id, wallet.includeInMainTotals])), [wallets]);

    const monthlySummary = useMemo(() => {
        const currentMonthKey = getMonthKeyFromDateValue(getLocalTodayDate());

        const totals = transactions.reduce(
            (acc, transaction) => {
                if (transaction.status !== "paid" || transaction.isNonCashSettlement) {
                    return acc;
                }

                // Mesmo critério do balanço da Home: conta no mês em que foi paga, não no agendado.
                const settledAt = transactionSettlementDate(transaction);
                if (!settledAt || format(settledAt, "yyyy-MM") !== currentMonthKey) {
                    return acc;
                }

                if ((walletInclusionById.get(transaction.inWallet) ?? true) === false) {
                    return acc;
                }

                if (transaction.type === "income" && transaction.systemKind !== "team_settlement") {
                    acc.receitas += countedValue(transaction);
                    return acc;
                }

                if (transaction.type === "spending" && transaction.paymentMethod !== "credit_card") {
                    acc.despesas += countedValue(transaction);
                }

                return acc;
            },
            { receitas: 0, despesas: 0 },
        );

        return {
            receitas: Number(totals.receitas.toFixed(2)),
            despesas: Number(totals.despesas.toFixed(2)),
        };
    }, [transactions, walletInclusionById]);

    const balance = useMemo(() => {
        return Number(headerBalanceExcludingGoals(summary.balance, goals, goalBalances, headerBalanceMode, (walletId) => walletInclusionById.get(walletId) ?? true).toFixed(2));
    }, [goalBalances, goals, headerBalanceMode, summary.balance, walletInclusionById]);

    return useMemo(
        () => ({
            balance,
            receitas: monthlySummary.receitas,
            despesas: monthlySummary.despesas,
            pendingInvoices: pendingInvoicesAmount,
        }),
        [balance, monthlySummary.despesas, monthlySummary.receitas, pendingInvoicesAmount],
    );
}
