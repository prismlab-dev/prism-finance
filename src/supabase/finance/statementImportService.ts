import type {
    ImportStatementDraft,
    StatementImportBatch,
    StatementImportPreview,
    StatementImportResult,
    StatementImportRow,
    StatementImportUndoResult,
    StatementRowStatus,
} from "../../context/finance/statementImport/types";
import { toRevision } from "../../lib/primitives";
import { getSupabaseClient } from "../supabaseClient";
import { parseRevisionConflict } from "./financeService";

interface PreviewResponse {
    revision: number | string;
    rows: { status: StatementRowStatus; match: { title: string; date: string; status: string } | null }[];
}

interface ImportResponse {
    revision: number | string;
    imported: number;
    already_imported: number;
    left_out: number;
}

interface UndoResponse {
    revision: number | string;
    removed: number;
    kept: number;
}

interface BatchRow {
    id: string;
    wallet_id: string;
    file_name: string | null;
    imported_count: number;
    created_at: string;
    undone_at: string | null;
    removed_count: number | null;
    kept_count: number | null;
}

interface SaveStatementImportParams extends ImportStatementDraft {
    clientId: string;
    defaults: { incomeCategoryId: string | null; expenseCategoryId: string | null; beneficiaryId: string | null };
}

async function callImportRpc<T>(name: string, args: Record<string, unknown>, teamId?: string): Promise<T> {
    const result = await getSupabaseClient().rpc(name, teamId ? { ...args, target_team_id: teamId } : args);
    if (result.error) {
        throw parseRevisionConflict(result.error) ?? result.error;
    }
    return result.data as T;
}

export async function previewStatementImport(walletId: string, rows: StatementImportRow[], teamId?: string): Promise<StatementImportPreview> {
    const response = await callImportRpc<PreviewResponse>("preview_statement_import", { target_wallet_id: walletId, statement_rows: rows }, teamId);
    return {
        revision: toRevision(response.revision),
        rows: response.rows.map(({ status, match }) => ({ status, match: match && { title: match.title, date: match.date, isPending: match.status === "pending" } })),
    };
}

export async function importStatement(params: SaveStatementImportParams, teamId?: string): Promise<StatementImportResult> {
    const response = await callImportRpc<ImportResponse>("import_statement", {
        expected_revision: params.revision,
        target_wallet_id: params.walletId,
        statement_rows: params.rows.map((row, index) => ({ ...row, import: params.chosenRows.has(index) })),
        defaults: {
            income_category_id: params.defaults.incomeCategoryId,
            expense_category_id: params.defaults.expenseCategoryId,
            beneficiary_id: params.defaults.beneficiaryId,
        },
        statement_name: params.fileName,
        client_id: params.clientId,
    }, teamId);
    return { revision: toRevision(response.revision), imported: response.imported, alreadyImported: response.already_imported, leftOut: response.left_out };
}

export async function undoStatementImport(params: { batchId: string; revision: number; clientId: string }, teamId?: string): Promise<StatementImportUndoResult> {
    const response = await callImportRpc<UndoResponse>("undo_statement_import", {
        expected_revision: params.revision,
        target_batch_id: params.batchId,
        client_id: params.clientId,
    }, teamId);
    return { revision: toRevision(response.revision), removed: response.removed, kept: response.kept };
}

export async function listStatementImports(teamId?: string): Promise<StatementImportBatch[]> {
    const rows = await callImportRpc<BatchRow[]>("list_statement_imports", {}, teamId);
    return rows.map((row) => ({
        id: row.id,
        walletId: row.wallet_id,
        fileName: row.file_name,
        importedCount: row.imported_count,
        createdAt: row.created_at,
        undone: row.undone_at ? { removed: row.removed_count ?? 0, kept: row.kept_count ?? 0 } : null,
    }));
}
