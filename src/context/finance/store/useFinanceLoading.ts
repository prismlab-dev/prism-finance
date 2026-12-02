import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeToFinanceRevisionMessages } from "../crossTabSync";
import { LOAD_ERROR_MESSAGE, shouldBlockOnLoadFailure } from "../loadFailure";
import { normalizeFinanceSnapshot } from "../snapshotNormalization/normalizeFinanceSnapshot";
import { toSupabaseFinanceData } from "../useFinanceSyncQueue";
import { resolveFavoriteWalletId } from "./favoriteSelection";
import type { FinanceSource } from "./financeSource";
import { applyLocalPlanningPreferences, prepareFinanceSnapshot } from "./prepareFinanceSnapshot";
import type { FamilyState } from "./useFamilyState";
import type { FinanceStoreState } from "./useFinanceStoreState";
import type { FinanceSyncBridge } from "./useFinanceSync";
import { DEFAULT_WALLET_ID } from "../domainConstants";
import { buildUserProfileData } from "../../../lib/userProfile";
import { createEmptySupabaseFinanceData, loadSupabaseFinanceIncrementally, subscribeToFinanceRevisionChanges } from "../../../supabase/finance";

export interface FinanceLoadingState {
    financeLoading: boolean;
    /** Carga inicial falhou sem escritas pendentes: o app mostra o erro em vez de um estado vazio. */
    loadError: string | null;
    retryLoad: () => void;
}

/**
 * Carrega o snapshot confirmado ao entrar (priorizando escritas pendentes) e acompanha
 * revisões novas vindas do Supabase Realtime e de outras abas.
 */
export function useFinanceLoading(params: { source: FinanceSource; profileVersion: number; state: FinanceStoreState; sync: FinanceSyncBridge; setFamilyState: FamilyState["setFamilyState"] }): FinanceLoadingState {
    const { source, profileVersion, state, sync, setFamilyState } = params;
    const { user, teamId, categorySeed, loadFinanceData, loadCurrentFamily } = source;
    const { profileRef, setProfile, commitSnapshot, setFavoriteWalletId, favoriteWalletIdRef } = state;
    const {
        financeSync,
        financeClientId,
        currentRevisionRef,
        latestAnnouncedRevisionRef,
        refreshFromConfirmedRevisionRef,
        lastAcknowledgedDataRef,
        offlineBaseDataRef,
        loadErrorRef,
        saveLocalSnapshotBackup,
        applyRemoteFinanceData,
    } = sync;
    const { enqueueSync, getPendingSyncData, hydratedUserId, retrySync } = financeSync;
    const [financeLoading, setFinanceLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    loadErrorRef.current = loadError;
    const retryLoad = useCallback(() => setLoadAttempt((attempt) => attempt + 1), []);

    // Dono ativo: leituras iniciadas por outra conta são descartadas depois de cada await.
    const activeUserIdRef = useRef(user?.uid ?? null);
    useEffect(() => {
        activeUserIdRef.current = user?.uid ?? null;
    }, [user?.uid]);

    useEffect(() => {
        let isActive = true;

        const loadFinance = async () => {
            if (!user) {
                const empty = normalizeFinanceSnapshot(null, null).snapshot;
                setProfile(null);
                commitSnapshot(empty);
                setFamilyState(null, []);
                setFavoriteWalletId(resolveFavoriteWalletId(DEFAULT_WALLET_ID, empty.wallets));
                setFinanceLoading(false);
                return;
            }

            // A fila de sync precisa ter recuperado as escritas pendentes deste usuário antes do primeiro load.
            setFinanceLoading(true);
            if (hydratedUserId !== user.uid) {
                return;
            }
            setLoadError(null);

            const profile = buildUserProfileData(user, { preferCurrentProfilePhoto: true });
            const pendingSyncFinance = getPendingSyncData();

            try {
                setProfile(profile);
                const remoteFinance = await loadFinanceData(user.uid);
                const remoteAcknowledgedData = remoteFinance.data ?? createEmptySupabaseFinanceData();
                const prepared = prepareFinanceSnapshot({ categorySeed, financeSource: pendingSyncFinance ?? remoteFinance.data, userId: user.uid, profile });
                const localSnapshot = applyLocalPlanningPreferences(prepared.snapshot, user.uid);

                if (!isActive) {
                    return;
                }

                // O Realtime pode já ter aplicado uma revisão mais nova durante a carga.
                const isLatestRevision = remoteFinance.revision >= currentRevisionRef.current;
                if (isLatestRevision) {
                    currentRevisionRef.current = remoteFinance.revision;
                    lastAcknowledgedDataRef.current = remoteAcknowledgedData;
                    favoriteWalletIdRef.current = prepared.favoriteWalletId;
                    commitSnapshot(localSnapshot);
                    setFavoriteWalletId(prepared.favoriteWalletId);
                    saveLocalSnapshotBackup(localSnapshot, "load-success", prepared.favoriteWalletId);
                }

                const familyContext = await loadCurrentFamily().catch((error) => {
                    console.error("Failed to load family data:", error);
                    return { family: null, sharedWishlists: [] };
                });
                if (!isActive) {
                    return;
                }
                setFamilyState(familyContext.family, familyContext.sharedWishlists);

                if (!isLatestRevision) {
                    // Escritas pendentes ainda são enviadas; a revisão mais nova já está na tela.
                    if (pendingSyncFinance) retrySync();
                } else if (!pendingSyncFinance && (!remoteFinance.data || prepared.changed)) {
                    enqueueSync(toSupabaseFinanceData(localSnapshot, prepared.favoriteWalletId), {
                        baseRevision: remoteFinance.revision,
                        baseData: remoteAcknowledgedData,
                    });
                } else if (pendingSyncFinance) {
                    retrySync();
                }
            } catch (error) {
                console.error("Failed to load finance data:", error);
                if (isActive) {
                    setProfile(profile);
                    if (shouldBlockOnLoadFailure(pendingSyncFinance !== null)) {
                        setLoadError(LOAD_ERROR_MESSAGE);
                        return;
                    }
                    const fallback = prepareFinanceSnapshot({ categorySeed, financeSource: pendingSyncFinance, userId: user.uid, profile });
                    offlineBaseDataRef.current = toSupabaseFinanceData(fallback.snapshot, fallback.favoriteWalletId);
                    commitSnapshot(fallback.snapshot);
                    setFamilyState(null, []);
                    setFavoriteWalletId(fallback.favoriteWalletId);
                }
            } finally {
                if (isActive) {
                    setFinanceLoading(false);
                }
            }
        };

        void loadFinance();

        return () => {
            isActive = false;
        };
    }, [
        categorySeed,
        commitSnapshot,
        currentRevisionRef,
        enqueueSync,
        favoriteWalletIdRef,
        getPendingSyncData,
        hydratedUserId,
        lastAcknowledgedDataRef,
        loadAttempt,
        loadCurrentFamily,
        loadFinanceData,
        offlineBaseDataRef,
        profileVersion,
        retrySync,
        saveLocalSnapshotBackup,
        setFamilyState,
        setFavoriteWalletId,
        setProfile,
        user,
    ]);

    const refreshFromConfirmedRevision = useCallback(
        async (revision: number, trigger: string, updatedBy: string | null) => {
            if (!user || revision <= currentRevisionRef.current) {
                return;
            }

            // Eco da própria escrita: o snapshot local já está à frente.
            if (updatedBy === financeClientId) {
                currentRevisionRef.current = Math.max(currentRevisionRef.current, revision);
                return;
            }

            latestAnnouncedRevisionRef.current = Math.max(latestAnnouncedRevisionRef.current, revision);
            // Com uma escrita em voo, o ACK pede esta revisão de novo (applyConfirmedRevision).
            if (getPendingSyncData()) {
                retrySync();
                return;
            }

            const ownerId = user.uid;
            const isCurrentOwner = () => activeUserIdRef.current === ownerId;
            try {
                const acknowledgedData = lastAcknowledgedDataRef.current;
                const incremental = acknowledgedData ? await loadSupabaseFinanceIncrementally(acknowledgedData, currentRevisionRef.current, teamId) : null;
                if (!isCurrentOwner()) return;
                const loadedFinance =
                    !incremental || incremental.requiresFullReload
                        ? await loadFinanceData(ownerId)
                        : { data: incremental.data, revision: incremental.revision, tombstones: [] };
                if (!isCurrentOwner() || loadedFinance.revision <= currentRevisionRef.current) {
                    return;
                }
                if (getPendingSyncData()) {
                    retrySync();
                    return;
                }

                applyRemoteFinanceData({
                    financeData: loadedFinance.data,
                    revision: loadedFinance.revision,
                    profile: profileRef.current ?? buildUserProfileData(user),
                    trigger,
                });
                setFinanceLoading(false);
            } catch (error) {
                console.error("Failed to refresh finance data after revision update:", error);
            }
        },
        [applyRemoteFinanceData, currentRevisionRef, financeClientId, getPendingSyncData, lastAcknowledgedDataRef, latestAnnouncedRevisionRef, loadFinanceData, profileRef, retrySync, teamId, user],
    );

    useEffect(() => {
        refreshFromConfirmedRevisionRef.current = refreshFromConfirmedRevision;
    }, [refreshFromConfirmedRevision, refreshFromConfirmedRevisionRef]);

    useEffect(() => {
        if (!user) {
            return;
        }

        return subscribeToFinanceRevisionChanges(user.uid, (change) => {
            void refreshFromConfirmedRevision(change.revision, "supabase-realtime", change.updatedBy);
        });
    }, [refreshFromConfirmedRevision, user]);

    useEffect(() => {
        if (!user) {
            return;
        }

        return subscribeToFinanceRevisionMessages(user.uid, (message) => {
            void refreshFromConfirmedRevision(message.revision, "cross-tab-revision", message.updatedBy);
        });
    }, [refreshFromConfirmedRevision, user]);

    return { financeLoading, loadError, retryLoad };
}
