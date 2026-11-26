/**
 * Falha na carga inicial sem trabalho local pendente: não existe snapshot confiável,
 * então o app mostra o erro em vez de um estado vazio e bloqueia gravações.
 * Com pendências locais, elas continuam sendo a fonte e a fila de sync as reenvia.
 */
export function shouldBlockOnLoadFailure(hasPendingLocalData: boolean): boolean {
    return !hasPendingLocalData;
}

export const LOAD_ERROR_MESSAGE = "Não foi possível carregar seus dados. Nada foi perdido: eles continuam salvos na sua conta.";

export function assertSnapshotLoaded(loadError: string | null): void {
    if (loadError) {
        throw new Error("Seus dados ainda não foram carregados. Tente carregar novamente antes de editar.");
    }
}
