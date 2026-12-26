import type { StatementImportPreview, StatementImportPreviewRow, StatementImportRow, StatementRowStatus } from "./types";

export interface StatementReviewRow extends StatementImportRow, StatementImportPreviewRow {
    index: number;
}

export interface StatementReview {
    byStatus: Record<StatementRowStatus, StatementReviewRow[]>;
    /** Novas mais as que o usuário mandou importar. */
    importCount: number;
    /** Possíveis duplicadas e apagadas que o usuário não marcou. */
    leftOutCount: number;
}

/** Junta as linhas do arquivo à classificação do servidor. A regra de duplicidade vive só no Postgres. */
export function reviewStatementImport(rows: StatementImportRow[], preview: StatementImportPreview, chosenRows: ReadonlySet<number>): StatementReview {
    const byStatus: StatementReview["byStatus"] = { new: [], imported: [], deleted: [], possible_duplicate: [] };
    rows.forEach((row, index) => {
        const previewRow = preview.rows[index];
        if (!previewRow) throw new Error("A conferência voltou incompleta. Escolha o arquivo de novo.");
        byStatus[previewRow.status].push({ ...row, ...previewRow, index });
    });

    const optional = [...byStatus.possible_duplicate, ...byStatus.deleted];
    const chosenCount = optional.filter((row) => chosenRows.has(row.index)).length;
    return { byStatus, importCount: byStatus.new.length + chosenCount, leftOutCount: optional.length - chosenCount };
}
