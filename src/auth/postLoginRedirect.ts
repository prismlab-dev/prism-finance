const STORAGE_KEY = "prism:post-login-path";

/** Aceita só caminho relativo do próprio app (path + query + hash); qualquer outra coisa é descartada. */
export function resolveInternalPath(value: string | null | undefined, origin: string): string | null {
    if (!value || !value.startsWith("/") || value.startsWith("//")) {
        return null;
    }

    try {
        const url = new URL(value, origin);
        if (url.origin !== origin || url.pathname === "/") {
            return null;
        }
        return `${url.pathname}${url.search}${url.hash}`;
    } catch {
        return null;
    }
}

/** Guarda o destino atual antes de sair para o OAuth, que volta sempre à raiz. */
export function savePostLoginPath(path: string, origin: string = window.location.origin): void {
    const safePath = resolveInternalPath(path, origin);
    try {
        if (safePath) {
            sessionStorage.setItem(STORAGE_KEY, safePath);
        }
    } catch {
        // Sem storage o login segue normal, só sem retomar o destino.
    }
}

/** Devolve o destino guardado uma única vez, revalidado. */
export function consumePostLoginPath(origin: string = window.location.origin): string | null {
    try {
        const stored = sessionStorage.getItem(STORAGE_KEY);
        sessionStorage.removeItem(STORAGE_KEY);
        return resolveInternalPath(stored, origin);
    } catch {
        return null;
    }
}
