import { useCallback, useMemo, useRef, useState } from "react";
import { useFinanceActions } from "../../../../context/FinanceContext";
import { describeStatementImportError } from "../../../../context/finance/statementImport/errors";
import { reviewStatementImport } from "../../../../context/finance/statementImport/reviewStatementImport";
import type { StatementImportPreview, StatementImportResult, StatementImportRow } from "../../../../context/finance/statementImport/types";
import { isFinanceRevisionConflictError } from "../../../../supabase/finance";

export interface StatementFile {
    name: string;
    rows: StatementImportRow[];
    skippedRows: string[];
}

export type StatementImportFeedback = { type: "error" | "success" | "info"; message: string } | null;

const NO_ROWS: ReadonlySet<number> = new Set();

function plural(count: number, singular: string, pluralForm: string): string {
    return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function describeImportResult({ imported, alreadyImported, leftOut }: StatementImportResult): string {
    const details = [
        alreadyImported > 0 ? `${plural(alreadyImported, "já estava", "já estavam")} na carteira` : null,
        leftOut > 0 ? `${plural(leftOut, "ficou", "ficaram")} de fora` : null,
    ].filter(Boolean);
    const summary = imported > 0 ? `${plural(imported, "transação importada", "transações importadas")}` : "Nenhuma transação nova";
    return `${[summary, ...details].join("; ")}.`;
}

/** Arquivo escolhido, conferência do servidor para a carteira e escolhas do usuário. */
export function useStatementImport() {
    const { previewStatementImport, importStatement } = useFinanceActions();
    const [file, setFile] = useState<StatementFile | null>(null);
    const [checked, setChecked] = useState<{ walletId: string; preview: StatementImportPreview } | null>(null);
    const [chosenRows, setChosenRows] = useState<ReadonlySet<number>>(NO_ROWS);
    const [isBusy, setIsBusy] = useState(false);
    const [feedback, setFeedback] = useState<StatementImportFeedback>(null);
    // Trocar de carteira ou de arquivo no meio da conferência descarta a resposta anterior.
    const requestRef = useRef(0);

    const review = useMemo(() => (file && checked ? reviewStatementImport(file.rows, checked.preview, chosenRows) : null), [checked, chosenRows, file]);

    const check = useCallback(
        async (nextFile: StatementFile, walletId: string, message: StatementImportFeedback = null) => {
            const request = ++requestRef.current;
            setFile(nextFile);
            setChecked(null);
            setChosenRows(NO_ROWS);
            setFeedback(message);
            setIsBusy(true);
            try {
                const preview = await previewStatementImport(walletId, nextFile.rows);
                if (requestRef.current === request) setChecked({ walletId, preview });
            } catch (error) {
                if (requestRef.current === request) setFeedback({ type: "error", message: describeStatementImportError(error) });
            } finally {
                if (requestRef.current === request) setIsBusy(false);
            }
        },
        [previewStatementImport],
    );

    const reset = useCallback((message: StatementImportFeedback = null) => {
        requestRef.current += 1;
        setFile(null);
        setChecked(null);
        setChosenRows(NO_ROWS);
        setIsBusy(false);
        setFeedback(message);
    }, []);

    const chooseRows = useCallback((indexes: number[], isChosen: boolean) => {
        setChosenRows((current) => {
            const next = new Set(current);
            indexes.forEach((index) => (isChosen ? next.add(index) : next.delete(index)));
            return next;
        });
    }, []);

    /** Devolve `true` quando algo entrou na carteira. */
    const confirm = useCallback(async (): Promise<boolean> => {
        if (!file || !checked || isBusy) return false;
        setIsBusy(true);
        setFeedback(null);
        try {
            const result = await importStatement({ walletId: checked.walletId, fileName: file.name, rows: file.rows, revision: checked.preview.revision, chosenRows });
            reset({ type: "success", message: describeImportResult(result) });
            return result.imported > 0;
        } catch (error) {
            if (isFinanceRevisionConflictError(error)) {
                await check(file, checked.walletId, { type: "info", message: "Seus dados mudaram enquanto você conferia, e nada foi importado. Refiz a conferência: veja de novo antes de confirmar." });
                return false;
            }
            setFeedback({ type: "error", message: describeStatementImportError(error) });
            setIsBusy(false);
            return false;
        }
    }, [check, checked, chosenRows, file, importStatement, isBusy, reset]);

    return { file, review, chosenRows, isBusy, feedback, setFeedback, check, chooseRows, confirm, reset };
}
