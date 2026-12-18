import { useCallback, useMemo } from "react";
import type { FinanceActionsValue } from "../contextTypes";
import { findDefaultCategoryId } from "../categoryDefaults";
import { publishFinanceRevisionToTabs } from "../crossTabSync";
import { DEFAULT_BENEFICIARY_NAME } from "../domainConstants";
import { findBeneficiaryByName, findCurrentUserSelfBeneficiary } from "../helpers";
import { IMPORT_NOT_LOADED_MESSAGE, IMPORT_OFFLINE_MESSAGE, IMPORT_PENDING_SYNC_MESSAGE } from "../statementImport/errors";
import type { ImportStatementDraft, StatementImportRow } from "../statementImport/types";
import type { FinanceSource } from "./financeSource";
import type { FinanceStoreState } from "./useFinanceStoreState";
import type { FinanceSyncBridge } from "./useFinanceSync";
import { importStatement, isFinanceRevisionConflictError, listStatementImports, previewStatementImport, undoStatementImport } from "../../../supabase/finance";

type StatementImportActions = Pick<FinanceActionsValue, "previewStatementImport" | "importStatement" | "listStatementImports" | "undoStatementImport">;

/**
 * Importação de extrato direto no Postgres. Não usa a fila offline: ela guarda o snapshot de destino,
 * e quem decide o que já entrou é o servidor, no instante da gravação.
 */
export function useStatementImportActions(source: FinanceSource, state: FinanceStoreState, sync: FinanceSyncBridge): StatementImportActions {
    const { user, teamId } = source;
    const { snapshotRef } = state;
    const { financeSync, financeClientId, currentRevisionRef, lastAcknowledgedDataRef, loadErrorRef, refreshFromConfirmedRevisionRef } = sync;
    const { getPendingSyncData } = financeSync;
    // Autor diferente do da aba: o eco do Realtime recarrega esta aba mesmo se a resposta da RPC se perder.
    const importClientId = `${financeClientId}:import`;

    const requireSyncedBook = useCallback(() => {
        if (navigator.onLine === false) throw new Error(IMPORT_OFFLINE_MESSAGE);
        if (!user || loadErrorRef.current || !lastAcknowledgedDataRef.current) throw new Error(IMPORT_NOT_LOADED_MESSAGE);
        if (getPendingSyncData()) throw new Error(IMPORT_PENDING_SYNC_MESSAGE);
        return user;
    }, [getPendingSyncData, lastAcknowledgedDataRef, loadErrorRef, user]);

    const applyCommittedRevision = useCallback(
        async (ownerId: string, revision: number) => {
            publishFinanceRevisionToTabs(ownerId, revision, importClientId);
            await refreshFromConfirmedRevisionRef.current(revision, "statement-import", importClientId);
        },
        [importClientId, refreshFromConfirmedRevisionRef],
    );

    const preview = useCallback(
        async (walletId: string, rows: StatementImportRow[]) => {
            requireSyncedBook();
            return previewStatementImport(walletId, rows, teamId);
        },
        [requireSyncedBook, teamId],
    );

    const runImport = useCallback(
        async (draft: ImportStatementDraft) => {
            const owner = requireSyncedBook();
            const { categories, beneficiaries } = snapshotRef.current;
            const beneficiary = findCurrentUserSelfBeneficiary(beneficiaries, owner.uid) ?? findBeneficiaryByName(beneficiaries, DEFAULT_BENEFICIARY_NAME);
            try {
                const result = await importStatement({
                    ...draft,
                    clientId: importClientId,
                    defaults: {
                        incomeCategoryId: findDefaultCategoryId("income", categories),
                        expenseCategoryId: findDefaultCategoryId("expense", categories),
                        beneficiaryId: beneficiary?.id ?? null,
                    },
                }, teamId);
                await applyCommittedRevision(owner.uid, result.revision);
                return result;
            } catch (error) {
                // O livro mudou depois da prévia: atualiza aqui e deixa o usuário conferir de novo.
                if (isFinanceRevisionConflictError(error)) {
                    await refreshFromConfirmedRevisionRef.current(error.currentRevision, "statement-import-conflict", null);
                }
                throw error;
            }
        },
        [applyCommittedRevision, importClientId, refreshFromConfirmedRevisionRef, requireSyncedBook, snapshotRef, teamId],
    );

    const list = useCallback(() => listStatementImports(teamId), [teamId]);

    const undo = useCallback(
        async (batchId: string) => {
            const owner = requireSyncedBook();
            const undoAt = (revision: number) => undoStatementImport({ batchId, revision, clientId: importClientId }, teamId);
            // O servidor recalcula o que foi editado no commit, então repetir sobre a revisão atual é seguro.
            const result = await undoAt(currentRevisionRef.current).catch((error) => {
                if (isFinanceRevisionConflictError(error)) return undoAt(error.currentRevision);
                throw error;
            });
            await applyCommittedRevision(owner.uid, result.revision);
            return result;
        },
        [applyCommittedRevision, currentRevisionRef, importClientId, requireSyncedBook, teamId],
    );

    return useMemo(
        () => ({ previewStatementImport: preview, importStatement: runImport, listStatementImports: list, undoStatementImport: undo }),
        [list, preview, runImport, undo],
    );
}
