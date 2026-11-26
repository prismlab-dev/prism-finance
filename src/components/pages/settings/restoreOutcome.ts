import type { FinanceSyncValue } from "../../../context/finance/contextTypes";

export type RestoreOutcome = "pending" | "accepted" | "failed";

/** A restauração só vale quando o servidor aceitou a alteração: fila vazia e sincronização sem erro. */
export function resolveRestoreOutcome(sync: Pick<FinanceSyncValue, "status" | "pendingCount" | "hasPendingSync">): RestoreOutcome {
    if (sync.status === "error") return "failed";
    return sync.status === "syncing" || sync.pendingCount > 0 || sync.hasPendingSync ? "pending" : "accepted";
}
