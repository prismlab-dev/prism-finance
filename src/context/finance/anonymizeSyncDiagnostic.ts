// Tira os dados do usuário do diagnóstico enviado automaticamente, mantendo as relações:
// o mesmo texto vira sempre o mesmo apelido (renomear "Mercado" para "Feira" aparece como texto_1 → texto_2)
// e todos os valores são multiplicados pelo mesmo fator, então zeros, sinais, igualdades e somas continuam batendo.

const TEXT_KEYS = new Set([
    "name", "title", "description", "notes", "beneficiary_name", "category_name", "subcategory_name",
    "link", "image_url", "avatar_image", "email", "display_name", "note", "text", "cardName",
    // O estado local (camelCase) entra só para apelidar os nomes citados nas ações recentes.
    "beneficiaryName", "categoryName", "subcategoryName", "imageUrl", "avatarImage",
]);
const MONEY_KEYS = new Set([
    "amount", "balance", "balance_after", "credit_limit", "initial_balance", "paid_amount", "total_amount", "value", "settledAmount",
]);
const MONEY_IN_TEXT = /R\$\s*-?[\d.]+(,\d+)?/g;

/** `knownData` não é enviado: só ensina os nomes que podem aparecer no texto livre. */
export function anonymizeSyncDiagnostic<T>(diagnostic: T, knownData?: unknown, factor = 0.5 + Math.random() * 1.5): T {
    const aliases = new Map<string, string>();
    const alias = (text: string) => {
        if (!aliases.has(text)) aliases.set(text, `texto_${aliases.size + 1}`);
        return aliases.get(text)!;
    };
    const scale = (value: unknown) => {
        const number = Number(value);
        return value === null || value === "" || Number.isNaN(number) ? value : Math.round(number * factor * 100) / 100;
    };

    const walk = (value: unknown, key?: string): unknown => {
        if (Array.isArray(value)) return value.map((item) => walk(item));
        if (value && typeof value === "object") {
            return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, walk(child, childKey)]));
        }
        if (key && TEXT_KEYS.has(key) && typeof value === "string" && value) return alias(value);
        if (key && MONEY_KEYS.has(key)) return scale(value);
        return value;
    };
    const structured = walk(diagnostic);
    walk(knownData);

    // Ações e mensagens de erro são texto livre: troca os textos já conhecidos pelos apelidos e esconde valores em reais.
    // ponytail: um texto digitado que não está nas alterações nem no estado local passa; ampliar se aparecer nos relatórios.
    const known = [...aliases].filter(([text]) => text.length >= 3).sort(([a], [b]) => b.length - a.length);
    const scrub = (text: string) => known.reduce((acc, [text_, name]) => acc.split(text_).join(name), text).replace(MONEY_IN_TEXT, "R$ ***");
    const scrubAll = (value: unknown): unknown => {
        if (typeof value === "string") return scrub(value);
        if (Array.isArray(value)) return value.map(scrubAll);
        if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubAll(v)]));
        return value;
    };
    return scrubAll(structured) as T;
}
