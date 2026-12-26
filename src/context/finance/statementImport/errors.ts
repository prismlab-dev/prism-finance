import { describeFinanceSyncError } from "../financeSyncErrors";

export const IMPORT_OFFLINE_MESSAGE = "Você está sem conexão. Importar e desfazer precisam do servidor, que confere o que já entrou. Conecte-se e tente de novo.";
export const IMPORT_PENDING_SYNC_MESSAGE = "Há alterações suas esperando a sincronização. Aguarde terminar e tente de novo, para a conferência considerar tudo.";
export const IMPORT_NOT_LOADED_MESSAGE = "Seus dados ainda não foram carregados. Tente de novo em instantes.";

const IMPORT_ERRORS = [
    ["IMPORT_WALLET_NOT_FOUND", "Esta carteira não existe mais. Escolha outra."],
    ["IMPORT_TOO_MANY_ROWS", "O arquivo passa de 2.000 linhas. Divida por período: partes que se repetem não duplicam."],
    ["IMPORT_ROWS_INVALID", "O arquivo tem linhas que o servidor não aceitou. Nada foi importado."],
    ["IMPORT_ALREADY_UNDONE", "Esta importação já foi desfeita."],
    ["IMPORT_BATCH_NOT_FOUND", "Esta importação não existe mais."],
    ["TEAM_FINANCE_FORBIDDEN", "Seu papel na equipe não permite importar neste livro."],
    ["statement timeout", "O arquivo é grande demais para importar de uma vez. Nada foi importado. Divida por período: partes que se repetem não duplicam."],
    // PostgREST responde PGRST202 quando a função não existe: o app chegou antes da migration.
    ["PGRST202", "A importação de extrato ainda não está disponível neste servidor. Tente mais tarde."],
    // A resposta se perdeu: o servidor pode ou não ter gravado, e conferir de novo é seguro.
    ["Failed to fetch", "A conexão caiu antes da resposta. Quando voltar, confira o arquivo de novo: o que já entrou aparece como já importado."],
] as const;

export function describeStatementImportError(error: unknown): string {
    const { code = "", message = "" } = (typeof error === "object" && error !== null ? error : {}) as { code?: unknown; message?: unknown };
    const raw = `${String(code)} ${String(message)}`;
    // Safari e Firefox usam outros textos para a mesma falha de rede.
    const isNetworkError = /Failed to fetch|Load failed|NetworkError/i.test(raw);
    const known = IMPORT_ERRORS.find(([key]) => raw.includes(key) || (isNetworkError && key === "Failed to fetch"));
    return known?.[1] ?? describeFinanceSyncError(error).message;
}
