import { monthPeriod } from "./recurrence/period";
import { projectInvoiceForecasts } from "./invoiceForecasts";
import { projectOccurrences } from "./recurrence/projectOccurrences";
import type { OccurrencePeriod } from "./recurrence/types";
import { toTransactionList } from "./financeCore";
import { useMemo } from "react";
import type { FamilySummary, SharedWishlistSnapshot } from "../familyTypes";
import {
    createFinanceSnapshot,
    type Beneficiary,
    type Category,
    type CreditCard,
    type CreditCardInvoice,
    type FinanceSnapshot,
    type GoalBalance,
    type GoalSettings,
    type InvoiceStatus,
    type PaymentMethod,
    type PlanningRevenueOverride,
    type PlanningSimulatedExpense,
    type PlanningSimulatedIncome,
    type PlanningState,
    type ResolvedTransactionCategory,
    type Tag,
    type WishItem,
    type WishItemPriority,
    type Transaction,
    type TransactionEntity,
    type TransactionDraft,
    type TransactionListItem,
    type TransactionStatus,
    type TransactionSystemKind,
    type TransactionTag,
    type TransactionType,
    type Wallet,
} from "../financeTypes";
import {
    FinanceActionsContext,
    FinanceBeneficiariesContext,
    FinanceFamilyContext,
    FinanceCategoriesContext,
    FinanceCreditCardInvoicesContext,
    FinanceCreditCardsContext,
    FinanceFavoriteWalletContext,
    FinanceFavoriteCreditCardContext,
    FinanceGoalBalancesContext,
    FinanceGoalSettingsContext,
    FinanceLedgerEntriesContext,
    FinancePlanningContext,
    FinanceSessionContext,
    FinanceStoredTransactionsContext,
    FinanceSummaryContext,
    FinanceSyncContext,
    FinanceSharedWishlistsContext,
    FinanceTagsContext,
    FinanceWishItemsContext,
    FinanceTransactionsContext,
    FinanceTransactionGroupsContext,
    FinanceTransactionTagsContext,
    FinanceWalletsContext,
    useRequiredContext,
} from "./contexts";
import type { FinanceContextType } from "./contextTypes";

export type {
    FamilySummary,
    Beneficiary,
    Category,
    CreditCard,
    CreditCardInvoice,
    FinanceSnapshot,
    GoalBalance,
    GoalSettings,
    InvoiceStatus,
    PaymentMethod,
    PlanningRevenueOverride,
    PlanningSimulatedExpense,
    PlanningSimulatedIncome,
    PlanningState,
    ResolvedTransactionCategory,
    SharedWishlistSnapshot,
    Tag,
    WishItem,
    WishItemPriority,
    Transaction,
    TransactionEntity,
    TransactionDraft,
    TransactionListItem,
    TransactionStatus,
    TransactionSystemKind,
    TransactionTag,
    TransactionType,
    Wallet,
};

export function useFinanceSession() {
    return useRequiredContext(FinanceSessionContext, "useFinanceSession");
}

export function useFinanceFamily() {
    return useRequiredContext(FinanceFamilyContext, "useFinanceFamily");
}

export function useFinanceSharedWishlists() {
    return useRequiredContext(FinanceSharedWishlistsContext, "useFinanceSharedWishlists");
}

export function useFinanceFavoriteWallet() {
    return useRequiredContext(FinanceFavoriteWalletContext, "useFinanceFavoriteWallet");
}

export function useFinanceFavoriteCreditCard() {
    return useRequiredContext(FinanceFavoriteCreditCardContext, "useFinanceFavoriteCreditCard");
}

export function useFinanceWallets() {
    return useRequiredContext(FinanceWalletsContext, "useFinanceWallets");
}

export function useFinanceCreditCards() {
    return useRequiredContext(FinanceCreditCardsContext, "useFinanceCreditCards");
}

export function useFinanceCreditCardInvoices(period?: OccurrencePeriod) {
    const invoices = useRequiredContext(FinanceCreditCardInvoicesContext, "useFinanceCreditCardInvoices");
    const transactions = useFinanceTransactions(period ?? monthPeriod(undefined, 2));
    const cards = useFinanceCreditCards();
    return useMemo(() => projectInvoiceForecasts(invoices, transactions, cards), [invoices, transactions, cards]);
}

export function useFinanceBeneficiaries() {
    return useRequiredContext(FinanceBeneficiariesContext, "useFinanceBeneficiaries");
}

export function useFinanceCategories() {
    return useRequiredContext(FinanceCategoriesContext, "useFinanceCategories");
}

export function useFinanceTags() {
    return useRequiredContext(FinanceTagsContext, "useFinanceTags");
}

export function useFinanceWishItems() {
    return useRequiredContext(FinanceWishItemsContext, "useFinanceWishItems");
}

export function useFinanceTransactionGroups() {
    return useRequiredContext(FinanceTransactionGroupsContext, "useFinanceTransactionGroups");
}

export function useFinanceStoredTransactions() {
    return useRequiredContext(FinanceStoredTransactionsContext, "useFinanceStoredTransactions");
}

export function useFinanceTransactionTags() {
    return useRequiredContext(FinanceTransactionTagsContext, "useFinanceTransactionTags");
}

export function useFinanceLedgerEntries() {
    return useRequiredContext(FinanceLedgerEntriesContext, "useFinanceLedgerEntries");
}

export function useFinanceTransactions(period?: OccurrencePeriod) {
    const storedList = useRequiredContext(FinanceTransactionsContext, "useFinanceTransactions");
    const invoices = useRequiredContext(FinanceCreditCardInvoicesContext, "useFinanceTransactions");
    const groups = useFinanceTransactionGroups();
    const stored = useFinanceStoredTransactions();
    const links = useFinanceTransactionTags();
    const cards = useFinanceCreditCards();
    const categories = useFinanceCategories();
    const beneficiaries = useFinanceBeneficiaries();
    const tags = useFinanceTags();
    const { startDate, endDate: resolvedEndDate } = period ?? monthPeriod();
    const userId = useFinanceSession().user?.uid;
    return useMemo(() => {
        const projected = projectOccurrences({ groups, transactions: stored, transactionTags: links, creditCards: cards, creditCardInvoices: invoices, period: { startDate, endDate: resolvedEndDate } });
        const forecasts = projected.transactions.filter((transaction) => transaction.isProjected);
        return storedList.concat(toTransactionList(forecasts, groups, categories, beneficiaries, tags, projected.transactionTags, userId));
    }, [storedList, groups, stored, links, cards, invoices, categories, beneficiaries, tags, startDate, resolvedEndDate, userId]);
}

export function useFinancePlanning() {
    return useRequiredContext(FinancePlanningContext, "useFinancePlanning");
}

export function useFinanceGoalBalances(): Map<string, GoalBalance> {
    return useRequiredContext(FinanceGoalBalancesContext, "useFinanceGoalBalances");
}

export function useFinanceGoalSettings(): GoalSettings {
    return useRequiredContext(FinanceGoalSettingsContext, "useFinanceGoalSettings");
}

export function useFinanceSummary() {
    return useRequiredContext(FinanceSummaryContext, "useFinanceSummary");
}

export function useFinanceActions() {
    return useRequiredContext(FinanceActionsContext, "useFinanceActions");
}

export function useFinanceSync() {
    return useRequiredContext(FinanceSyncContext, "useFinanceSync");
}

export function useFinance(): FinanceContextType {
    const { user, profile, loading, profileVersion } = useFinanceSession();
    const family = useFinanceFamily();
    const sharedWishlists = useFinanceSharedWishlists();
    const favoriteWalletId = useFinanceFavoriteWallet();
    const favoriteCreditCardId = useFinanceFavoriteCreditCard();
    const wallets = useFinanceWallets();
    const creditCards = useFinanceCreditCards();
    const creditCardInvoices = useFinanceCreditCardInvoices();
    const canonicalInvoices = useRequiredContext(FinanceCreditCardInvoicesContext, "useFinance");
    const beneficiaries = useFinanceBeneficiaries();
    const categories = useFinanceCategories();
    const tags = useFinanceTags();
    const wishItems = useFinanceWishItems();
    const transactionGroups = useFinanceTransactionGroups();
    const storedTransactions = useFinanceStoredTransactions();
    const transactionTags = useFinanceTransactionTags();
    const ledgerEntries = useFinanceLedgerEntries();
    const transactions = useFinanceTransactions();
    const planning = useFinancePlanning();
    const goalBalancesById = useFinanceGoalBalances();
    const goalSettings = useFinanceGoalSettings();
    const { despesas, receitas, balance } = useFinanceSummary();
    const actions = useFinanceActions();
    const sync = useFinanceSync();

    const finance = useMemo(() => {
        if (!user) {
            return null;
        }
        return createFinanceSnapshot(
            wallets,
            creditCards,
            canonicalInvoices,
            favoriteCreditCardId,
            transactionGroups,
            storedTransactions,
            ledgerEntries,
            beneficiaries,
            categories,
            tags,
            wishItems,
            transactionTags,
            planning,
            Array.from(goalBalancesById.values()),
            goalSettings,
        );
    }, [beneficiaries, categories, canonicalInvoices, creditCards, favoriteCreditCardId, goalBalancesById, goalSettings, ledgerEntries, planning, storedTransactions, tags, transactionGroups, transactionTags, user, wallets, wishItems]);

    return useMemo(
        () => ({
            user,
            profile,
            loading,
            profileVersion,
            family,
            sharedWishlists,
            finance,
            favoriteWalletId,
            wallets,
            favoriteCreditCardId,
            creditCards,
            creditCardInvoices,
            beneficiaries,
            categories,
            tags,
            wishItems,
            transactions,
            planning,
            despesas,
            receitas,
            balance,
            sync,
            ...actions,
        }),
        [
            actions,
            balance,
            beneficiaries,
            categories,
            creditCardInvoices,
            creditCards,
            despesas,
            family,
            favoriteCreditCardId,
            favoriteWalletId,
            finance,
            loading,
            planning,
            profile,
            profileVersion,
            receitas,
            sharedWishlists,
            sync,
            tags,
            transactions,
            user,
            wallets,
            wishItems,
        ],
    );
}
