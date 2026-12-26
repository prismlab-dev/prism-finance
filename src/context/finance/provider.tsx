import type { ReactNode } from "react";
import { useMemo } from "react";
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
} from "./contexts";
import { withActionLog } from "../../lib/userActionLog";
import type { FinanceActionsValue, FinanceSessionValue, FinanceSummaryValue } from "./contextTypes";
import { useFinanceStore } from "./useFinanceStore";

export function FinanceProvider({ children, teamId }: { children: ReactNode; teamId?: string }) {
    const store = useFinanceStore(teamId);

    const sessionValue = useMemo<FinanceSessionValue>(
        () => ({
            user: store.user,
            profile: store.profile,
            loading: store.loading,
            family: store.family,
            profileVersion: store.profileVersion,
        }),
        [store.family, store.loading, store.profile, store.profileVersion, store.user],
    );

    const summaryValue = useMemo<FinanceSummaryValue>(
        () => ({
            despesas: store.despesas,
            receitas: store.receitas,
            balance: store.balance,
        }),
        [store.balance, store.despesas, store.receitas],
    );

    const goalBalancesValue = useMemo(() => new Map(store.goalBalances.map((item) => [item.goalId, item])), [store.goalBalances]);

    const actionsValue = useMemo<FinanceActionsValue>(
        () => withActionLog<FinanceActionsValue>({
            setStartBalance: store.setStartBalance,
            setFavoriteWallet: store.setFavoriteWallet,
            setWalletActive: store.setWalletActive,
            deleteWallet: store.deleteWallet,
            permanentlyDeleteWallet: store.permanentlyDeleteWallet,
            updateFinance: store.updateFinance,
            addTransaction: store.addTransaction,
            updateTransaction: store.updateTransaction,
            updateTransactionsBulk: store.updateTransactionsBulk,
            materializeTransaction: store.materializeTransaction,
            markTransactionAsPaid: store.markTransactionAsPaid,
            setTransactionStatus: store.setTransactionStatus,
            deleteTransaction: store.deleteTransaction,
            deleteTransactionsBulk: store.deleteTransactionsBulk,
            deleteTransactionWithScope: store.deleteTransactionWithScope,
            updateInvoicePaymentTransaction: store.updateInvoicePaymentTransaction,
            updatePlanningState: store.updatePlanningState,
            updateGoalSettings: store.updateGoalSettings,
            clearTransactions: store.clearTransactions,
            previewStatementImport: store.previewStatementImport,
            importStatement: store.importStatement,
            listStatementImports: store.listStatementImports,
            undoStatementImport: store.undoStatementImport,
            addWallet: store.addWallet,
            addBeneficiary: store.addBeneficiary,
            addCategory: store.addCategory,
            addTag: store.addTag,
            addWishItem: store.addWishItem,
            reorderBeneficiaries: store.reorderBeneficiaries,
            reorderCategories: store.reorderCategories,
            reorderTags: store.reorderTags,
            setBeneficiaryActive: store.setBeneficiaryActive,
            permanentlyDeleteBeneficiary: store.permanentlyDeleteBeneficiary,
            setCategoryActive: store.setCategoryActive,
            permanentlyDeleteCategory: store.permanentlyDeleteCategory,
            setTagActive: store.setTagActive,
            permanentlyDeleteTag: store.permanentlyDeleteTag,
            addCreditCard: store.addCreditCard,
            setFavoriteCreditCard: store.setFavoriteCreditCard,
            setCreditCardActive: store.setCreditCardActive,
            deleteCreditCard: store.deleteCreditCard,
            permanentlyDeleteCreditCard: store.permanentlyDeleteCreditCard,
            payCreditCardInvoice: store.payCreditCardInvoice,
            setCreditCardInvoicesPaidState: store.setCreditCardInvoicesPaidState,
            removeWishItem: store.removeWishItem,
            completeGoal: store.completeGoal,
            createFamily: store.createFamily,
            generateFamilyInvite: store.generateFamilyInvite,
            joinFamilyByCode: store.joinFamilyByCode,
            removeFamilyMember: store.removeFamilyMember,
        }),
        [
            store.addBeneficiary,
            store.addCategory,
            store.addTag,
            store.addWishItem,
            store.addTransaction,
            store.updateTransaction,
            store.updateTransactionsBulk,
            store.addWallet,
            store.clearTransactions,
            store.previewStatementImport,
            store.importStatement,
            store.listStatementImports,
            store.undoStatementImport,
            store.deleteTransaction,
            store.deleteTransactionsBulk,
            store.deleteTransactionWithScope,
            store.updateInvoicePaymentTransaction,
            store.updatePlanningState,
            store.updateGoalSettings,
            store.materializeTransaction,
            store.markTransactionAsPaid,
            store.setTransactionStatus,
            store.reorderBeneficiaries,
            store.reorderCategories,
            store.reorderTags,
            store.setFavoriteWallet,
            store.setWalletActive,
            store.deleteWallet,
            store.permanentlyDeleteWallet,
            store.setBeneficiaryActive,
            store.permanentlyDeleteBeneficiary,
            store.setCategoryActive,
            store.permanentlyDeleteCategory,
            store.setTagActive,
            store.permanentlyDeleteTag,
            store.setStartBalance,
            store.addCreditCard,
            store.setFavoriteCreditCard,
            store.setCreditCardActive,
            store.deleteCreditCard,
            store.permanentlyDeleteCreditCard,
            store.payCreditCardInvoice,
            store.setCreditCardInvoicesPaidState,
            store.removeWishItem,
            store.completeGoal,
            store.createFamily,
            store.generateFamilyInvite,
            store.joinFamilyByCode,
            store.removeFamilyMember,
            store.updateFinance,
        ],
    );

    return (
        <FinanceSessionContext.Provider value={sessionValue}>
            <FinanceFamilyContext.Provider value={store.family}>
                <FinanceSharedWishlistsContext.Provider value={store.sharedWishlists}>
                    <FinanceFavoriteWalletContext.Provider value={store.favoriteWalletId}>
                        <FinanceFavoriteCreditCardContext.Provider value={store.favoriteCreditCardId}>
                            <FinanceWalletsContext.Provider value={store.wallets}>
                                <FinanceCreditCardsContext.Provider value={store.creditCards}>
                                    <FinanceCreditCardInvoicesContext.Provider value={store.creditCardInvoices}>
                                        <FinanceBeneficiariesContext.Provider value={store.beneficiaries}>
                                            <FinanceCategoriesContext.Provider value={store.categories}>
                                                <FinanceTagsContext.Provider value={store.tags}>
                                                    <FinanceWishItemsContext.Provider value={store.wishItems}>
                                                        <FinanceTransactionGroupsContext.Provider value={store.transactionGroups}>
                                                            <FinanceStoredTransactionsContext.Provider value={store.storedTransactions}>
                                                                <FinanceTransactionTagsContext.Provider value={store.transactionTags}>
                                                                    <FinanceLedgerEntriesContext.Provider value={store.ledgerEntries}>
                                                                        <FinanceTransactionsContext.Provider value={store.transactions}>
                                                                            <FinancePlanningContext.Provider value={store.planning}>
                                                                                <FinanceGoalBalancesContext.Provider value={goalBalancesValue}>
                                                                                    <FinanceGoalSettingsContext.Provider value={store.goalSettings}>
                                                                                        <FinanceSummaryContext.Provider value={summaryValue}>
                                                                                            <FinanceActionsContext.Provider value={actionsValue}>
                                                                                                <FinanceSyncContext.Provider value={store.sync}>{children}</FinanceSyncContext.Provider>
                                                                                            </FinanceActionsContext.Provider>
                                                                                        </FinanceSummaryContext.Provider>
                                                                                    </FinanceGoalSettingsContext.Provider>
                                                                                </FinanceGoalBalancesContext.Provider>
                                                                            </FinancePlanningContext.Provider>
                                                                        </FinanceTransactionsContext.Provider>
                                                                    </FinanceLedgerEntriesContext.Provider>
                                                                </FinanceTransactionTagsContext.Provider>
                                                            </FinanceStoredTransactionsContext.Provider>
                                                        </FinanceTransactionGroupsContext.Provider>
                                                    </FinanceWishItemsContext.Provider>
                                                </FinanceTagsContext.Provider>
                                            </FinanceCategoriesContext.Provider>
                                        </FinanceBeneficiariesContext.Provider>
                                    </FinanceCreditCardInvoicesContext.Provider>
                                </FinanceCreditCardsContext.Provider>
                            </FinanceWalletsContext.Provider>
                        </FinanceFavoriteCreditCardContext.Provider>
                    </FinanceFavoriteWalletContext.Provider>
                </FinanceSharedWishlistsContext.Provider>
            </FinanceFamilyContext.Provider>
        </FinanceSessionContext.Provider>
    );
}
