import { useMemo } from "react";
import { useAuthListener } from "../../hooks/useAuthListener";
import type { FinanceStoreValue } from "./contextTypes";
import { calculateFinanceSummary } from "./financeSummary";
import { calculateTotalBalance } from "./ledger";
import { useFinanceSource } from "./store/financeSource";
import type { FinanceStoreKernel } from "./store/storeKernel";
import { useBeneficiaryActions } from "./store/useBeneficiaryActions";
import { useCategoryActions } from "./store/useCategoryActions";
import { useCreditCardActions } from "./store/useCreditCardActions";
import { useFamilyState } from "./store/useFamilyState";
import { useFinanceLoading } from "./store/useFinanceLoading";
import { useFinanceStoreState } from "./store/useFinanceStoreState";
import { useFinanceSync } from "./store/useFinanceSync";
import { usePlanningActions } from "./store/usePlanningActions";
import { useStatementImportActions } from "./store/useStatementImportActions";
import { useTagAndWishlistActions } from "./store/useTagAndWishlistActions";
import { useTransactionActions } from "./store/useTransactionActions";
import { useWalletActions } from "./store/useWalletActions";
import { toTransactionList } from "./transactionList";

/**
 * Orquestra o store financeiro: estado local (cache), sincronização com o servidor,
 * carregamento e as ações por domínio. As regras vivem nos módulos de `store/` e do domínio.
 */
export function useFinanceStore(teamId?: string): FinanceStoreValue {
    const { user: authUser, loading: authLoading, profileVersion } = useAuthListener();
    // No livro da equipe o dono é a equipe (ver useFinanceSource).
    const source = useFinanceSource(authUser, teamId);
    const { user } = source;
    const state = useFinanceStoreState();
    const familyState = useFamilyState(source);
    const sync = useFinanceSync(source, state);
    const { financeLoading, loadError, retryLoad } = useFinanceLoading({ source, profileVersion, state, sync, setFamilyState: familyState.setFamilyState });

    // As ações dependem só dos membros estáveis do kernel (refs e callbacks), não da identidade do objeto.
    const kernel: FinanceStoreKernel = { user, state, persistFinanceFields: sync.persistFinanceFields, persistFullSnapshot: sync.persistFullSnapshot };

    const walletActions = useWalletActions(kernel);
    const creditCardActions = useCreditCardActions(kernel);
    const beneficiaryActions = useBeneficiaryActions(kernel);
    const categoryActions = useCategoryActions(kernel);
    const tagAndWishlistActions = useTagAndWishlistActions(kernel);
    const transactionActions = useTransactionActions(kernel);
    const planningActions = usePlanningActions(kernel);
    const statementImportActions = useStatementImportActions(source, state, sync);

    const { snapshot, favoriteWalletId, profile } = state;
    const { wallets, transactionGroups, transactions: storedTransactions, categories, beneficiaries, tags, transactionTags } = snapshot;
    const transactions = useMemo(
        () => toTransactionList(storedTransactions, transactionGroups, categories, beneficiaries, tags, transactionTags, user?.uid),
        [beneficiaries, categories, storedTransactions, tags, transactionGroups, transactionTags, user?.uid],
    );
    const summary = useMemo(() => calculateFinanceSummary(wallets, transactionGroups, storedTransactions, user?.uid), [storedTransactions, transactionGroups, user?.uid, wallets]);
    const balance = useMemo(() => calculateTotalBalance(wallets), [wallets]);
    const loading = authLoading || financeLoading;
    const syncValue = useMemo(() => ({ ...sync.financeSync, loadError, retryLoad }), [loadError, retryLoad, sync.financeSync]);

    return useMemo(
        () => ({
            user,
            profile,
            loading,
            profileVersion,
            family: familyState.family,
            sharedWishlists: familyState.sharedWishlists,
            favoriteWalletId,
            favoriteCreditCardId: snapshot.favoriteCreditCardId,
            wallets,
            creditCards: snapshot.creditCards,
            creditCardInvoices: snapshot.creditCardInvoices,
            beneficiaries,
            categories,
            tags,
            wishItems: snapshot.wishItems,
            transactionGroups,
            storedTransactions,
            transactionTags,
            ledgerEntries: snapshot.ledgerEntries,
            transactions,
            planning: snapshot.planning,
            goalBalances: snapshot.goalBalances,
            goalSettings: snapshot.goalSettings,
            despesas: summary.despesas,
            receitas: summary.receitas,
            balance,
            sync: syncValue,
            updateFinance: sync.updateFinance,
            ...walletActions,
            ...creditCardActions,
            ...beneficiaryActions,
            ...categoryActions,
            ...tagAndWishlistActions,
            ...transactionActions,
            ...planningActions,
            ...statementImportActions,
            ...familyState.actions,
        }),
        [
            balance,
            beneficiaries,
            beneficiaryActions,
            categories,
            categoryActions,
            creditCardActions,
            familyState.actions,
            familyState.family,
            familyState.sharedWishlists,
            favoriteWalletId,
            loading,
            planningActions,
            profile,
            profileVersion,
            snapshot.creditCardInvoices,
            snapshot.creditCards,
            snapshot.favoriteCreditCardId,
            snapshot.goalBalances,
            snapshot.goalSettings,
            snapshot.ledgerEntries,
            snapshot.planning,
            snapshot.wishItems,
            statementImportActions,
            storedTransactions,
            summary.despesas,
            summary.receitas,
            sync.updateFinance,
            syncValue,
            tagAndWishlistActions,
            tags,
            transactionActions,
            transactionGroups,
            transactionTags,
            transactions,
            user,
            walletActions,
        ],
    );
}
