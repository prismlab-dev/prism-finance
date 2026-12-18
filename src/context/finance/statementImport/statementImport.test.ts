import { describe, expect, it } from "vitest";
import { describeStatementImportError } from "./errors";
import { reviewStatementImport } from "./reviewStatementImport";
import type { StatementImportPreview, StatementImportRow, StatementRowStatus } from "./types";

const STATUSES: StatementRowStatus[] = ["new", "imported", "possible_duplicate", "deleted", "possible_duplicate"];
const rows: StatementImportRow[] = STATUSES.map((status, index) => ({ date: "2026-03-10", amount: -index - 1, description: status }));
const preview: StatementImportPreview = { revision: 4, rows: STATUSES.map((status) => ({ status, match: null })) };

describe("reviewStatementImport", () => {
    it("deixa possíveis duplicadas e apagadas de fora até o usuário escolher", () => {
        const review = reviewStatementImport(rows, preview, new Set());
        expect(review.importCount).toBe(1);
        expect(review.leftOutCount).toBe(3);
        expect(review.byStatus.possible_duplicate.map((row) => row.index)).toEqual([2, 4]);
    });

    it("soma só as escolhas válidas: já importada nunca entra", () => {
        const review = reviewStatementImport(rows, preview, new Set([1, 2, 3]));
        expect(review.importCount).toBe(3);
        expect(review.leftOutCount).toBe(1);
    });

    it("recusa uma conferência incompleta em vez de esconder linhas", () => {
        expect(() => reviewStatementImport(rows, { revision: 4, rows: preview.rows.slice(1) }, new Set())).toThrow("incompleta");
    });
});

describe("describeStatementImportError", () => {
    it.each([
        [{ code: "PGRST202", message: "Could not find the function public.preview_statement_import" }, "ainda não está disponível"],
        [{ code: "57014", message: "canceling statement due to statement timeout" }, "Nada foi importado"],
        [{ code: "", message: "TypeError: Failed to fetch" }, "confira o arquivo de novo"],
        [new TypeError("Load failed"), "confira o arquivo de novo"],
        [{ code: "22023", message: "IMPORT_ALREADY_UNDONE" }, "já foi desfeita"],
        [new Error("Outra falha"), "Outra falha"],
    ])("explica %o", (error, expected) => {
        expect(describeStatementImportError(error)).toContain(expected);
    });
});
