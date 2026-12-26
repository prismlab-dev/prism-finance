import type { ReactNode } from "react";
import { useMemo } from "react";
import { TeamContext } from "../../context/team/TeamContext";

const NO_TEAM = { team: null, loading: false, refreshTeam: async () => {} };
import {
    FinanceActionsContext,
    FinanceBeneficiariesContext,
    FinanceCategoriesContext,
    FinanceCreditCardInvoicesContext,
    FinanceCreditCardsContext,
    FinanceFamilyContext,
    FinanceFavoriteCreditCardContext,
    FinanceFavoriteWalletContext,
    FinanceGoalBalancesContext,
    FinanceGoalSettingsContext,
    FinanceLedgerEntriesContext,
    FinancePlanningContext,
    FinanceSessionContext,
    FinanceSharedWishlistsContext,
    FinanceStoredTransactionsContext,
    FinanceSummaryContext,
    FinanceSyncContext,
    FinanceTagsContext,
    FinanceTransactionGroupsContext,
    FinanceTransactionTagsContext,
    FinanceTransactionsContext,
    FinanceWalletsContext,
    FinanceWishItemsContext,
} from "../../context/finance/contexts";
import type { FinanceActionsValue, FinanceSessionValue, FinanceSyncValue } from "../../context/finance/contextTypes";
import {
    SAMPLE_FAMILY,
    SAMPLE_FAVORITE_WALLET_ID,
    SAMPLE_IMPORT_BATCHES,
    SAMPLE_PROFILE,
    SAMPLE_SHARED_WISHLISTS,
    SAMPLE_SNAPSHOT,
    SAMPLE_TRANSACTIONS,
    SAMPLE_USER,
} from "./sampleFinance";

// Conferência de extrato: um pouco de cada situação, na ordem das linhas do arquivo.
const SAMPLE_ROW_STATUSES = ["new", "imported", "possible_duplicate", "deleted"] as const;

const SAMPLE_RESULTS: Partial<FinanceActionsValue> = {
    previewStatementImport: async (_walletId, rows) => ({
        revision: 1,
        rows: rows.map((row, index) => {
            const status = SAMPLE_ROW_STATUSES[index % SAMPLE_ROW_STATUSES.length];
            return { status, match: status === "possible_duplicate" ? { title: "Lançada à mão", date: row.date, isPending: false } : null };
        }),
    }),
    importStatement: async () => ({ revision: 2, imported: 3, alreadyImported: 1, leftOut: 1 }),
    undoStatementImport: async () => ({ revision: 3, removed: 11, kept: 1 }),
    listStatementImports: async () => SAMPLE_IMPORT_BATCHES,
};

// Toda ação do app vira um no-op assíncrono que registra no painel Actions do Storybook (console).
// Uma função por ação: identidade nova a cada acesso refaria os efeitos sem parar.
const createAction = (name: string) => async (...args: unknown[]) => {
    console.info(`[mock] ${String(name)}`, ...args);
    const sample = SAMPLE_RESULTS[name as keyof FinanceActionsValue] as ((...values: unknown[]) => unknown) | undefined;
    if (sample) return sample(...args);
    if (name === "generateFamilyInvite") {
        return { inviteId: "invite-demo", code: "ABCD-1234", createdBy: SAMPLE_USER.uid, status: "pending", createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString() };
    }
    return undefined;
};

const actionCache = new Map<string, ReturnType<typeof createAction>>();

const actionsProxy = new Proxy({} as FinanceActionsValue, {
    get: (_target, key) => {
        const name = String(key);
        if (!actionCache.has(name)) actionCache.set(name, createAction(name));
        return actionCache.get(name);
    },
});

const SYNC: FinanceSyncValue = {
    status: "synced",
    pendingCount: 0,
    lastSyncedAt: new Date().toISOString(),
    lastError: null,
    hasPendingSync: false,
    retrySync: () => undefined,
    restoreConfirmedData: async () => undefined,
    copySyncDiagnostic: async () => undefined,
    loadError: null,
    retryLoad: () => undefined,
};

const SAMPLE_GOAL_BALANCES = new Map(SAMPLE_SNAPSHOT.goalBalances.map((item) => [item.goalId, item]));

/** Alimenta os contextos financeiros com dados fictícios (sem Supabase). */
export function MockFinanceProvider({ children, sync = SYNC, actions = actionsProxy }: { children: ReactNode; sync?: FinanceSyncValue; actions?: FinanceActionsValue }) {
    const session = useMemo<FinanceSessionValue>(
        () => ({ user: SAMPLE_USER, profile: SAMPLE_PROFILE, loading: false, family: SAMPLE_FAMILY, profileVersion: 1 }),
        [],
    );
    const summary = useMemo(
        () => ({ despesas: SAMPLE_SNAPSHOT.despesas, receitas: SAMPLE_SNAPSHOT.receitas, balance: SAMPLE_SNAPSHOT.wallets.reduce((total, wallet) => total + wallet.balance, 0) }),
        [],
    );
    const s = SAMPLE_SNAPSHOT;

    return (
        <FinanceSessionContext.Provider value={session}>
            <FinanceFamilyContext.Provider value={SAMPLE_FAMILY}>
                <FinanceSharedWishlistsContext.Provider value={SAMPLE_SHARED_WISHLISTS}>
                    <FinanceFavoriteWalletContext.Provider value={SAMPLE_FAVORITE_WALLET_ID}>
                        <FinanceFavoriteCreditCardContext.Provider value={s.favoriteCreditCardId}>
                            <FinanceWalletsContext.Provider value={s.wallets}>
                                <FinanceCreditCardsContext.Provider value={s.creditCards}>
                                    <FinanceCreditCardInvoicesContext.Provider value={s.creditCardInvoices}>
                                        <FinanceBeneficiariesContext.Provider value={s.beneficiaries}>
                                            <FinanceCategoriesContext.Provider value={s.categories}>
                                                <FinanceTagsContext.Provider value={s.tags}>
                                                    <FinanceWishItemsContext.Provider value={s.wishItems}>
                                                        <FinanceTransactionGroupsContext.Provider value={s.transactionGroups}>
                                                            <FinanceStoredTransactionsContext.Provider value={s.transactions}>
                                                                <FinanceTransactionTagsContext.Provider value={s.transactionTags}>
                                                                    <FinanceLedgerEntriesContext.Provider value={s.ledgerEntries}>
                                                                        <FinanceTransactionsContext.Provider value={SAMPLE_TRANSACTIONS}>
                                                                            <FinancePlanningContext.Provider value={s.planning}>
                                                                                <FinanceSummaryContext.Provider value={summary}>
                                                                                    <FinanceActionsContext.Provider value={actions}>
                                                                                        <FinanceGoalBalancesContext.Provider value={SAMPLE_GOAL_BALANCES}>
                                                                                            <FinanceGoalSettingsContext.Provider value={s.goalSettings}>
                                                                                                <FinanceSyncContext.Provider value={sync}><TeamContext.Provider value={NO_TEAM}>{children}</TeamContext.Provider></FinanceSyncContext.Provider>
                                                                                            </FinanceGoalSettingsContext.Provider>
                                                                                        </FinanceGoalBalancesContext.Provider>
                                                                                    </FinanceActionsContext.Provider>
                                                                                </FinanceSummaryContext.Provider>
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
