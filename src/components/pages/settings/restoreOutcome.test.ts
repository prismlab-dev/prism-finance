import { describe, expect, it } from "vitest";
import { resolveRestoreOutcome } from "./restoreOutcome";

describe("resolveRestoreOutcome", () => {
    it("fica pendente enquanto a alteração está na fila ou em envio", () => {
        expect(resolveRestoreOutcome({ status: "syncing", pendingCount: 1, hasPendingSync: true })).toBe("pending");
        expect(resolveRestoreOutcome({ status: "synced", pendingCount: 1, hasPendingSync: true })).toBe("pending");
    });

    it("confirma só quando o servidor aceitou e a fila esvaziou", () => {
        expect(resolveRestoreOutcome({ status: "synced", pendingCount: 0, hasPendingSync: false })).toBe("accepted");
    });

    it("sinaliza falha quando a sincronização rejeita", () => {
        expect(resolveRestoreOutcome({ status: "error", pendingCount: 1, hasPendingSync: true })).toBe("failed");
    });
});
