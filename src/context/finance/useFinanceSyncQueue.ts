import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FinanceSnapshot } from "../financeTypes";
import type { FinanceSyncStatus, FinanceSyncValue } from "./contextTypes";
import { version } from "../../../package.json";
import { getRecentUserActions } from "../../lib/userActionLog";
import { toSupabasePlanningState } from "../../lib/planningLocalPreferences";
import { anonymizeSyncDiagnostic } from "./anonymizeSyncDiagnostic";
import { describeFinanceSyncError } from "./financeSyncErrors";
import type { mergeSupabaseFinanceData } from "./financeSyncMerge";
import { persistConflictResolution } from "./persistConflictResolution";
import { persistPendingSync } from "./persistPendingSync";
import { recoverPendingSync } from "./recoverPendingSync";
import {
    buildFinanceChangesPayload,
    isFinanceRevisionConflictError,
    sendSyncErrorReport,
    type SaveSupabaseFinanceDataParams,
    type SupabaseFinanceData,
    type SupabaseFinanceLoadResult,
    type SupabaseFinanceSaveResult,
} from "../../supabase/finance";
import { claimFinancePendingSyncId } from "./crossTabSync";
import {
    readPendingFinanceSync,
    removePendingFinanceSync,
    writePendingFinanceSync,
    type PendingFinanceSync,
} from "./pendingFinanceSyncStorage";

interface EnqueueFinanceSyncContext {
    baseRevision: number;
    baseData: SupabaseFinanceData;
}

type MergeFinanceSyncDataParams = Parameters<typeof mergeSupabaseFinanceData>[0];

interface UseFinanceSyncQueueParams {
    userId: string | null;
    clientId: string;
    saveFinanceData: (params: SaveSupabaseFinanceDataParams) => Promise<SupabaseFinanceSaveResult>;
    loadFinanceData: (userId: string) => Promise<SupabaseFinanceLoadResult>;
    mergeFinanceData: (params: MergeFinanceSyncDataParams) => SupabaseFinanceData;
    onSyncAccepted: (financeData: SupabaseFinanceData, revision: number) => void;
    onConflictMerged: (financeData: SupabaseFinanceData, baseData: SupabaseFinanceData, revision: number) => void;
    backupPendingData: (financeData: SupabaseFinanceData) => Promise<void>;
}

interface UseFinanceSyncQueueValue extends Omit<FinanceSyncValue, "loadError" | "retryLoad"> {
    hydratedUserId: string | null;
    enqueueSync: (financeData: SupabaseFinanceData, context: EnqueueFinanceSyncContext) => void;
    getPendingSyncData: () => SupabaseFinanceData | null;
    getPendingSyncBaseRevision: () => number | null;
}

const RETRY_DELAYS_MS = [2000, 5000, 10000, 30000];
let lastPendingSyncQueuedAtMs = 0;

function createQueuedAt(): string {
    const nowMs = Date.now();
    lastPendingSyncQueuedAtMs = Math.max(nowMs, lastPendingSyncQueuedAtMs + 1);
    return new Date(lastPendingSyncQueuedAtMs).toISOString();
}

function createPendingSync(financeData: SupabaseFinanceData, context: EnqueueFinanceSyncContext): PendingFinanceSync {
    return {
        queuedAt: createQueuedAt(),
        baseRevision: context.baseRevision,
        baseData: context.baseData,
        targetData: financeData,
    };
}

function replacePendingTargetData(pendingSync: PendingFinanceSync, targetData: SupabaseFinanceData): PendingFinanceSync {
    return {
        ...pendingSync,
        queuedAt: createQueuedAt(),
        targetData,
    };
}

function resolveErrorMessage(error: unknown): string {
    return describeFinanceSyncError(error).message;
}

function summarizeFinanceSyncData(financeData: SupabaseFinanceData): Record<string, number> {
    return {
        wallets: financeData.wallets.length,
        creditCards: financeData.creditCards.length,
        creditCardInvoices: financeData.creditCardInvoices.length,
        beneficiaries: financeData.beneficiaries.length,
        categories: financeData.categories.length,
        tags: financeData.tags.length,
        wishItems: financeData.wishItems.length,
        transactionGroups: financeData.transactionGroups.length,
        transactions: financeData.transactions.length,
        ledgerEntries: financeData.ledgerEntries.length,
        transactionTags: financeData.transactionTags.length,
    };
}

function logFinanceSyncError(params: { error: unknown; pendingSync: PendingFinanceSync; retryAttempt: number; userId: string }): void {
    console.log("[FinanceSync] Erro ao sincronizar dados financeiros", {
        error: params.error,
        queuedAt: params.pendingSync.queuedAt,
        baseRevision: params.pendingSync.baseRevision,
        retryAttempt: params.retryAttempt,
        userId: params.userId,
        dataSummary: summarizeFinanceSyncData(params.pendingSync.targetData),
    });
}

function logPendingStorageError(error: unknown): void {
    console.error("Failed to persist the pending finance sync in IndexedDB:", error);
}

export function useFinanceSyncQueue({
    userId,
    clientId,
    saveFinanceData,
    loadFinanceData,
    mergeFinanceData,
    onSyncAccepted,
    onConflictMerged,
    backupPendingData,
}: UseFinanceSyncQueueParams): UseFinanceSyncQueueValue {
    const [status, setStatus] = useState<FinanceSyncStatus>("synced");
    const [pendingCount, setPendingCount] = useState(0);
    const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
    const [lastError, setLastError] = useState<string | null>(null);
    const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);

    const userIdRef = useRef(userId);
    const clientIdRef = useRef(clientId);
    const pendingSyncIdRef = useRef(clientId);
    const saveFinanceDataRef = useRef(saveFinanceData);
    const loadFinanceDataRef = useRef(loadFinanceData);
    const mergeFinanceDataRef = useRef(mergeFinanceData);
    const onSyncAcceptedRef = useRef(onSyncAccepted);
    const onConflictMergedRef = useRef(onConflictMerged);
    const backupPendingDataRef = useRef(backupPendingData);
    const pendingSyncRef = useRef<PendingFinanceSync | null>(null);
    const lastRawErrorRef = useRef<unknown>(null);
    const durablePendingQueuedAtRef = useRef<string | null>(null);
    const inFlightRef = useRef(false);
    const activeFlushIdRef = useRef(0);
    const retryAttemptRef = useRef(0);
    const retryTimerRef = useRef<number | null>(null);
    const isMountedRef = useRef(false);
    const hydratedUserIdRef = useRef<string | null>(null);
    const flushSyncRef = useRef<() => void>(() => undefined);
    const syncStateRef = useRef({ status, pendingCount });

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        clientIdRef.current = clientId;
    }, [clientId]);

    useEffect(() => {
        saveFinanceDataRef.current = saveFinanceData;
    }, [saveFinanceData]);

    useEffect(() => {
        loadFinanceDataRef.current = loadFinanceData;
    }, [loadFinanceData]);

    useEffect(() => {
        mergeFinanceDataRef.current = mergeFinanceData;
    }, [mergeFinanceData]);

    useEffect(() => {
        onSyncAcceptedRef.current = onSyncAccepted;
    }, [onSyncAccepted]);

    useEffect(() => {
        onConflictMergedRef.current = onConflictMerged;
    }, [onConflictMerged]);
    useEffect(() => { backupPendingDataRef.current = backupPendingData; }, [backupPendingData]);

    useEffect(() => {
        syncStateRef.current = { status, pendingCount };
    }, [pendingCount, status]);

    const clearRetryTimer = useCallback(() => {
        if (retryTimerRef.current === null) {
            return;
        }

        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
    }, []);

    const scheduleRetry = useCallback(() => {
        clearRetryTimer();

        const delay = RETRY_DELAYS_MS[Math.min(retryAttemptRef.current, RETRY_DELAYS_MS.length - 1)];
        retryAttemptRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            flushSyncRef.current();
        }, delay);
    }, [clearRetryTimer]);

    const handleRevisionConflict = useCallback(
        async (activeUserId: string, pendingSync: PendingFinanceSync): Promise<void> => {
            const remoteFinance = await loadFinanceDataRef.current(activeUserId);
            if (userIdRef.current !== activeUserId || pendingSyncRef.current?.queuedAt !== pendingSync.queuedAt) return;
            const remoteData = remoteFinance.data;
            if (!remoteData) {
                throw new Error("Nao foi possivel recarregar os dados remotos para resolver o conflito.");
            }

            const mergedData = mergeFinanceDataRef.current({
                baseData: pendingSync.baseData,
                remoteData,
                targetData: pendingSync.targetData,
                tombstones: remoteFinance.tombstones,
                baseRevision: pendingSync.baseRevision,
            });
            const mergedPendingSync = createPendingSync(mergedData, {
                baseRevision: remoteFinance.revision,
                baseData: remoteData,
            });

            const published = await persistConflictResolution({
                original: pendingSync,
                resolved: mergedPendingSync,
                isCurrent: (pending) => isMountedRef.current && userIdRef.current === activeUserId && pendingSyncRef.current?.queuedAt === pending.queuedAt,
                persist: (pending) => writePendingFinanceSync(activeUserId, pendingSyncIdRef.current, pending),
                publish: (pending) => {
                    pendingSyncRef.current = pending;
                    durablePendingQueuedAtRef.current = pending.queuedAt;
                },
            });
            if (!published) return;
            retryAttemptRef.current = 0;
            onConflictMergedRef.current(mergedData, remoteData, remoteFinance.revision);
            setStatus("syncing");
            setPendingCount(1);
            setLastError(null);
        },
        [],
    );

    const persistPendingThenFlush = useCallback((activeUserId: string, pendingSync: PendingFinanceSync) => {
        void persistPendingSync({
            pending: pendingSync,
            isCurrent: (candidate) => isMountedRef.current
                && userIdRef.current === activeUserId
                && pendingSyncRef.current?.queuedAt === candidate.queuedAt,
            persist: (candidate) => writePendingFinanceSync(activeUserId, pendingSyncIdRef.current, candidate),
            onDurable: (candidate) => {
                durablePendingQueuedAtRef.current = candidate.queuedAt;
                flushSyncRef.current();
            },
        }).catch((error) => {
            logPendingStorageError(error);
            if (!isMountedRef.current
                || userIdRef.current !== activeUserId
                || pendingSyncRef.current?.queuedAt !== pendingSync.queuedAt) {
                return;
            }
            setStatus("error");
            setPendingCount(1);
            setLastError("Não foi possível proteger as alterações locais no armazenamento do navegador. Tente novamente antes de sair.");
        });
    }, []);

    const flushSync = useCallback(() => {
        const activeUserId = userIdRef.current;
        const pendingSync = pendingSyncRef.current;

        if (!activeUserId || !pendingSync || inFlightRef.current) {
            return;
        }

        const flushId = activeFlushIdRef.current + 1;
        activeFlushIdRef.current = flushId;
        clearRetryTimer();
        inFlightRef.current = true;
        setStatus("syncing");
        setPendingCount(1);
        setLastError(null);

        void saveFinanceDataRef
            .current({
                userId: activeUserId,
                financeData: pendingSync.targetData,
                baseData: pendingSync.baseData,
                baseRevision: pendingSync.baseRevision,
                clientId: clientIdRef.current,
            })
            .then((result) => {
                if (!isMountedRef.current || userIdRef.current !== activeUserId) {
                    return;
                }

                const currentPendingSync = pendingSyncRef.current;
                if (currentPendingSync?.queuedAt === pendingSync.queuedAt) {
                    pendingSyncRef.current = null;
                    durablePendingQueuedAtRef.current = null;
                    void removePendingFinanceSync(activeUserId, pendingSyncIdRef.current, pendingSync.queuedAt).catch(logPendingStorageError);
                    retryAttemptRef.current = 0;
                    onSyncAcceptedRef.current(result.data, result.revision);
                    setStatus("synced");
                    setPendingCount(0);
                    setLastSyncedAt(new Date().toISOString());
                    setLastError(null);
                } else if (currentPendingSync) {
                    // Later edits were made against the sent target, not the old base: rebase them onto the ACK.
                    const rebasedData = mergeFinanceDataRef.current({
                        baseData: pendingSync.targetData,
                        remoteData: result.data,
                        targetData: currentPendingSync.targetData,
                    });
                    pendingSyncRef.current = createPendingSync(rebasedData, { baseRevision: result.revision, baseData: result.data });
                    retryAttemptRef.current = 0;
                    onConflictMergedRef.current(rebasedData, result.data, result.revision);
                    persistPendingThenFlush(activeUserId, pendingSyncRef.current);
                }
            })
            .catch((error) => {
                if (!isMountedRef.current || userIdRef.current !== activeUserId) {
                    return;
                }

                if (pendingSyncRef.current?.queuedAt !== pendingSync.queuedAt) {
                    return;
                }

                if (isFinanceRevisionConflictError(error)) {
                    return handleRevisionConflict(activeUserId, pendingSync)
                        .catch((conflictError) => {
                            if (!isMountedRef.current || userIdRef.current !== activeUserId || pendingSyncRef.current?.queuedAt !== pendingSync.queuedAt) {
                                return;
                            }

                            lastRawErrorRef.current = conflictError;
                            logFinanceSyncError({
                                error: conflictError,
                                pendingSync,
                                retryAttempt: retryAttemptRef.current,
                                userId: activeUserId,
                            });
                            setStatus("error");
                            setPendingCount(1);
                            setLastError(resolveErrorMessage(conflictError));
                            scheduleRetry();
                        });
                }

                lastRawErrorRef.current = error;
                logFinanceSyncError({
                    error,
                    pendingSync,
                    retryAttempt: retryAttemptRef.current,
                    userId: activeUserId,
                });
                setStatus("error");
                setPendingCount(1);
                setLastError(resolveErrorMessage(error));
                if (describeFinanceSyncError(error).retryAutomatically) scheduleRetry();
            })
            .finally(() => {
                if (activeFlushIdRef.current !== flushId) {
                    return;
                }

                inFlightRef.current = false;

                if (!isMountedRef.current || userIdRef.current !== activeUserId) {
                    return;
                }

                const currentPendingSync = pendingSyncRef.current;
                if (currentPendingSync
                    && currentPendingSync.queuedAt !== pendingSync.queuedAt
                    && durablePendingQueuedAtRef.current === currentPendingSync.queuedAt) {
                    flushSyncRef.current();
                }
            });
    }, [clearRetryTimer, handleRevisionConflict, persistPendingThenFlush, scheduleRetry]);

    useEffect(() => {
        flushSyncRef.current = flushSync;
    }, [flushSync]);

    useEffect(() => {
        const previousUserId = userIdRef.current;
        const previousPendingSync = pendingSyncRef.current;
        // A fila pertence ao dono: na troca, a pendência anterior fica só no registro durável dele.
        if (previousUserId && previousUserId !== userId && previousPendingSync
            && durablePendingQueuedAtRef.current !== previousPendingSync.queuedAt) {
            void writePendingFinanceSync(previousUserId, clientIdRef.current, previousPendingSync).catch(logPendingStorageError);
        }
        userIdRef.current = userId;
        pendingSyncRef.current = null;
        hydratedUserIdRef.current = null;
        durablePendingQueuedAtRef.current = null;
        setHydratedUserId(null);
        clearRetryTimer();
        activeFlushIdRef.current += 1;
        inFlightRef.current = false;
        retryAttemptRef.current = 0;

        if (!userId) {
            setStatus("synced");
            setPendingCount(0);
            setLastError(null);
            return;
        }

        let cancelled = false;
        void claimFinancePendingSyncId()
            .then((pendingSyncId) => {
                pendingSyncIdRef.current = pendingSyncId;
                return readPendingFinanceSync(userId, pendingSyncId);
            })
            .then((storedPendingSync) => {
                if (cancelled || userIdRef.current !== userId || pendingSyncRef.current) {
                    return;
                }
                pendingSyncRef.current = storedPendingSync;
                if (storedPendingSync) {
                    durablePendingQueuedAtRef.current = storedPendingSync.queuedAt;
                    setStatus("syncing");
                    setPendingCount(1);
                    setLastError(null);
                    return;
                }

                setStatus("synced");
                setPendingCount(0);
                setLastError(null);
            })
            .catch((error) => {
                if (!cancelled) {
                    logPendingStorageError(error);
                    setLastError(resolveErrorMessage(error));
                }
            })
            .finally(() => {
                if (!cancelled && userIdRef.current === userId) {
                    hydratedUserIdRef.current = userId;
                    setHydratedUserId(userId);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [clearRetryTimer, userId]);

    useEffect(() => {
        const handleOnline = () => {
            const activeUserId = userIdRef.current;
            const pendingSync = pendingSyncRef.current;
            if (!activeUserId || !pendingSync) return;
            if (durablePendingQueuedAtRef.current === pendingSync.queuedAt) flushSyncRef.current();
        };

        window.addEventListener("online", handleOnline);
        return () => window.removeEventListener("online", handleOnline);
    }, []);

    useEffect(() => {
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            const syncState = syncStateRef.current;
            if (syncState.status === "synced" && syncState.pendingCount === 0) {
                return;
            }

            event.preventDefault();
            event.returnValue = "";
        };

        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, []);

    const enqueueSync = useCallback((financeData: SupabaseFinanceData, context: EnqueueFinanceSyncContext) => {
        const activeUserId = userIdRef.current;
        if (!activeUserId || hydratedUserIdRef.current !== activeUserId) {
            return;
        }

        const currentPendingSync = pendingSyncRef.current;
        const pendingSync = currentPendingSync ? replacePendingTargetData(currentPendingSync, financeData) : createPendingSync(financeData, context);
        pendingSyncRef.current = pendingSync;
        setStatus("syncing");
        setPendingCount(1);
        setLastError(null);
        persistPendingThenFlush(activeUserId, pendingSync);
    }, [persistPendingThenFlush]);

    const restoreConfirmedData = useCallback(async () => {
        const activeUserId = userIdRef.current;
        const pending = pendingSyncRef.current;
        if (!activeUserId || !pending) return;
        if (inFlightRef.current) throw new Error("Aguarde a sincronização em andamento terminar.");
        const recoveryId = ++activeFlushIdRef.current;
        clearRetryTimer();
        inFlightRef.current = true;
        setStatus("syncing");
        try {
            await recoverPendingSync({
                load: () => loadFinanceDataRef.current(activeUserId),
                backup: () => backupPendingDataRef.current(pending.targetData),
                removePending: () => removePendingFinanceSync(activeUserId, pendingSyncIdRef.current, pending.queuedAt),
                isCurrent: () => isMountedRef.current && activeFlushIdRef.current === recoveryId && userIdRef.current === activeUserId && pendingSyncRef.current?.queuedAt === pending.queuedAt,
                publish: (remote) => {
                    pendingSyncRef.current = null;
                    durablePendingQueuedAtRef.current = null;
                    onSyncAcceptedRef.current(remote.data!, remote.revision);
                    setPendingCount(0);
                    setLastError(null);
                    setLastSyncedAt(new Date().toISOString());
                    setStatus("synced");
                },
            });
        } catch (error) {
            if (isMountedRef.current && activeFlushIdRef.current === recoveryId && userIdRef.current === activeUserId) {
                setStatus("error");
                setLastError(resolveErrorMessage(error));
            }
            throw error;
        } finally {
            if (activeFlushIdRef.current === recoveryId && userIdRef.current === activeUserId) {
                inFlightRef.current = false;
                const currentPendingSync = pendingSyncRef.current;
                if (currentPendingSync
                    && currentPendingSync.queuedAt !== pending.queuedAt
                    && durablePendingQueuedAtRef.current === currentPendingSync.queuedAt) {
                    flushSyncRef.current();
                }
            }
        }
    }, [clearRetryTimer]);

    const retrySync = useCallback(() => {
        retryAttemptRef.current = 0;
        const activeUserId = userIdRef.current;
        const pendingSync = pendingSyncRef.current;
        if (!activeUserId || !pendingSync) return;
        persistPendingThenFlush(activeUserId, pendingSync);
    }, [persistPendingThenFlush]);

    const buildSyncDiagnostic = useCallback(() => {
        const activeUserId = userIdRef.current;
        const pending = pendingSyncRef.current;
        return {
            generatedAt: new Date().toISOString(),
            appVersion: version,
            path: window.location.pathname,
            userAgent: navigator.userAgent,
            userId: activeUserId,
            syncStatus: status,
            lastSyncedAt,
            queuedAt: pending?.queuedAt ?? null,
            baseRevision: pending?.baseRevision ?? null,
            retryAttempt: retryAttemptRef.current,
            error: lastRawErrorRef.current,
            changes: activeUserId && pending ? buildFinanceChangesPayload(activeUserId, pending.baseData, pending.targetData) : null,
            recentActions: getRecentUserActions(),
        };
    }, [lastSyncedAt, status]);

    const copySyncDiagnostic = useCallback(async () => {
        await navigator.clipboard.writeText(JSON.stringify(buildSyncDiagnostic(), null, 2));
    }, [buildSyncDiagnostic]);

    // Avisa a equipe uma vez por fila com erro (as novas tentativas automáticas não reenviam).
    const reportedQueuedAtRef = useRef<string | null>(null);
    useEffect(() => {
        const queuedAt = pendingSyncRef.current?.queuedAt ?? null;
        if (status !== "error" || !queuedAt || reportedQueuedAtRef.current === queuedAt) return;
        reportedQueuedAtRef.current = queuedAt;
        sendSyncErrorReport(anonymizeSyncDiagnostic(buildSyncDiagnostic(), pendingSyncRef.current?.targetData))
            .catch((error) => {
                reportedQueuedAtRef.current = null;
                console.error("Failed to send the sync error report:", error);
            });
    }, [buildSyncDiagnostic, status]);

    const getPendingSyncData = useCallback((): SupabaseFinanceData | null => pendingSyncRef.current?.targetData ?? null, []);
    const getPendingSyncBaseRevision = useCallback((): number | null => pendingSyncRef.current?.baseRevision ?? null, []);
    const hasPendingSync = pendingCount > 0 || pendingSyncRef.current !== null;

    return useMemo(
        () => ({
            hydratedUserId,
            status,
            pendingCount,
            lastSyncedAt,
            lastError,
            hasPendingSync,
            retrySync,
            restoreConfirmedData,
            copySyncDiagnostic,
            enqueueSync,
            getPendingSyncData,
            getPendingSyncBaseRevision,
        }),
        [enqueueSync, getPendingSyncBaseRevision, getPendingSyncData, hasPendingSync, hydratedUserId, lastError, lastSyncedAt, pendingCount, retrySync, restoreConfirmedData, copySyncDiagnostic, status],
    );
}

export function toSupabaseFinanceData(snapshot: FinanceSnapshot, favoriteWalletId: string | null): SupabaseFinanceData {
    return {
        ...snapshot,
        planning: toSupabasePlanningState(snapshot.planning),
        favoriteWalletId,
    };
}
