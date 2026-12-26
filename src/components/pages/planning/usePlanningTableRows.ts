import { useState } from "react";
import type { PlanningTableId } from "./planningTables";

export const DEFAULT_TABLE_ROWS = 6;
export const MIN_TABLE_ROWS = 3;
const STORAGE_KEY = "prism.planning.tableRows";

function readStored(): Partial<Record<PlanningTableId, number>> {
    try {
        return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
    } catch {
        return {};
    }
}

/** Quantas linhas o card mostra: escolha de cada card, guardada neste navegador. */
export function usePlanningTableRows(tableId: PlanningTableId) {
    const [limit, setLimit] = useState(() => {
        const stored = readStored()[tableId];
        return typeof stored === "number" ? Math.max(MIN_TABLE_ROWS, stored) : DEFAULT_TABLE_ROWS;
    });

    const changeLimit = (next: number) => {
        setLimit(next);
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readStored(), [tableId]: next }));
        } catch {
            // Sem armazenamento, a escolha vale só até sair da página.
        }
    };

    return [limit, changeLimit] as const;
}
