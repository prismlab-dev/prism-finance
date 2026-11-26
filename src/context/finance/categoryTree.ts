import type { Category } from "./domainTypes";

/** O modelo tem dois níveis (categoria → subcategoria); registros mais profundos só existem por dados antigos. */
function rootIdOf(category: Category, byId: Map<string, Category>): string | null {
    const seen = new Set<string>();
    let current: Category | undefined = category;
    while (current?.parentId && !seen.has(current.id)) {
        seen.add(current.id);
        current = byId.get(current.parentId);
    }
    return current && !current.parentId ? current.id : null;
}

/**
 * Agrupa as categorias visíveis sob a raiz. Registros de 3º nível (ou mais) entram na lista da raiz,
 * depois das subcategorias diretas, para continuarem acessíveis e poderem ser reorganizados.
 */
export function groupCategoriesByRoot(all: Category[], visible: Category[]): Map<string, Category[]> {
    const byId = new Map(all.map((category) => [category.id, category]));
    const rootIds = new Set(all.filter((category) => !category.parentId).map((category) => category.id));
    const direct = new Map<string, Category[]>();
    const deeper = new Map<string, Category[]>();

    for (const category of visible) {
        if (!category.parentId) continue;
        const rootId = rootIdOf(category, byId);
        if (!rootId || !rootIds.has(rootId)) continue;
        const bucket = category.parentId === rootId ? direct : deeper;
        bucket.set(rootId, [...(bucket.get(rootId) ?? []), category]);
    }

    const grouped = new Map<string, Category[]>();
    for (const rootId of rootIds) {
        const items = [...(direct.get(rootId) ?? []), ...(deeper.get(rootId) ?? [])];
        if (items.length > 0) grouped.set(rootId, items);
    }
    return grouped;
}

/** Pais possíveis: só categorias raiz. O pai atual continua listado para registros antigos de 3º nível. */
export function selectableParentCategories(categories: Category[], type: Category["type"], editing: Category | null, hasDescendants: boolean): Category[] {
    return categories.filter((item) => item.type === type && item.id !== editing?.id && (item.id === editing?.parentId || (!hasDescendants && !item.parentId && item.isActive)));
}
