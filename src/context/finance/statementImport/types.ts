/** Linha do extrato: entrada positiva, saída negativa. */
export interface StatementImportRow {
    date: string;
    amount: number;
    description: string;
    /** Categoria escolhida; ausente usa a padrão. */
    category_id?: string;
}

/**
 * `new` = nunca importada; `imported` = já está na carteira; `deleted` = importada antes e apagada pelo usuário;
 * `possible_duplicate` = parece uma transação digitada à mão ou importada antes deste controle existir.
 */
export type StatementRowStatus = "new" | "imported" | "deleted" | "possible_duplicate";

export interface StatementImportPreviewRow {
    status: StatementRowStatus;
    /** Transação existente parecida, só em `possible_duplicate`. */
    match: { title: string; date: string; isPending: boolean } | null;
}

/** Classificação feita pelo servidor, na mesma ordem das linhas enviadas. */
export interface StatementImportPreview {
    revision: number;
    rows: StatementImportPreviewRow[];
}

export interface ImportStatementDraft {
    walletId: string;
    fileName: string;
    /** Revisão da prévia que o usuário conferiu; se o livro mudou desde então, nada é gravado. */
    revision: number;
    rows: StatementImportRow[];
    /** Índices de linhas `possible_duplicate` ou `deleted` que o usuário mandou importar. */
    chosenRows: ReadonlySet<number>;
}

export interface StatementImportResult {
    revision: number;
    imported: number;
    alreadyImported: number;
    leftOut: number;
}

export interface StatementImportUndoResult {
    revision: number;
    removed: number;
    /** Transações editadas depois da importação, que continuam na carteira. */
    kept: number;
}

export interface StatementImportBatch {
    id: string;
    walletId: string;
    fileName: string | null;
    importedCount: number;
    createdAt: string;
    undone: { removed: number; kept: number } | null;
}
