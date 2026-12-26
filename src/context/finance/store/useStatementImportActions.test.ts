// @vitest-environment happy-dom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeFinanceSnapshot } from "../financeCore";
import { IMPORT_NOT_LOADED_MESSAGE, IMPORT_OFFLINE_MESSAGE, IMPORT_PENDING_SYNC_MESSAGE } from "../statementImport/errors";
import type { FinanceSource } from "./financeSource";
import type { FinanceStoreState } from "./useFinanceStoreState";
import type { FinanceSyncBridge } from "./useFinanceSync";

const api = vi.hoisted(() => ({ preview: vi.fn(), save: vi.fn(), list: vi.fn(), undo: vi.fn(), publish: vi.fn() }));

vi.mock("../../../supabase/finance", () => {
    class FinanceRevisionConflictError extends Error {
        constructor(readonly currentRevision: number) {
            super("conflict");
        }
    }
    return {
        FinanceRevisionConflictError,
        isFinanceRevisionConflictError: (error: unknown) => error instanceof FinanceRevisionConflictError,
        previewStatementImport: api.preview,
        importStatement: api.save,
        listStatementImports: api.list,
        undoStatementImport: api.undo,
    };
});
vi.mock("../crossTabSync", () => ({ publishFinanceRevisionToTabs: api.publish }));

const { FinanceRevisionConflictError } = await import("../../../supabase/finance");
const { useStatementImportActions } = await import("./useStatementImportActions");

const rows = [{ date: "2026-03-10", amount: -5.5, description: "Café" }];
const draft = { walletId: "w1", fileName: "extrato.csv", revision: 7, rows, chosenRows: new Set<number>() };
const refresh = vi.fn(async () => undefined);

function render(overrides: { pending?: boolean; loaded?: boolean; loadError?: string | null; teamId?: string } = {}) {
    const { pending = false, loaded = true, loadError = null, teamId } = overrides;
    const { snapshot } = normalizeFinanceSnapshot(null, "owner", { defaultBeneficiaryName: "Eu" });
    const source = { user: { uid: "owner" }, teamId } as unknown as FinanceSource;
    const state = { snapshotRef: { current: snapshot } } as unknown as FinanceStoreState;
    const sync = {
        financeSync: { getPendingSyncData: () => (pending ? snapshot : null) },
        financeClientId: "tab",
        currentRevisionRef: { current: 7 },
        lastAcknowledgedDataRef: { current: loaded ? snapshot : null },
        loadErrorRef: { current: loadError },
        refreshFromConfirmedRevisionRef: { current: refresh },
    } as unknown as FinanceSyncBridge;
    return { snapshot, actions: renderHook(() => useStatementImportActions(source, state, sync)).result.current };
}

beforeEach(() => {
    vi.clearAllMocks();
    api.preview.mockResolvedValue({ revision: 7, rows: [] });
    api.save.mockResolvedValue({ revision: 8, imported: 1, alreadyImported: 0, leftOut: 0 });
    api.undo.mockResolvedValue({ revision: 9, removed: 1, kept: 0 });
});
afterEach(() => vi.restoreAllMocks());

describe("useStatementImportActions", () => {
    it.each([
        ["sem conexão", {}, false, IMPORT_OFFLINE_MESSAGE],
        ["com alterações locais na fila", { pending: true }, true, IMPORT_PENDING_SYNC_MESSAGE],
        ["sem snapshot confirmado", { loaded: false }, true, IMPORT_NOT_LOADED_MESSAGE],
        ["depois de uma carga que falhou", { loadError: "falhou" }, true, IMPORT_NOT_LOADED_MESSAGE],
    ])("bloqueia %s, sem chamar o servidor", async (_label, overrides, online, message) => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
        const { actions } = render(overrides);
        await expect(actions.previewStatementImport("w1", rows)).rejects.toThrow(message);
        await expect(actions.importStatement(draft)).rejects.toThrow(message);
        await expect(actions.undoStatementImport("b1")).rejects.toThrow(message);
        expect([api.preview, api.save, api.undo].every((call) => call.mock.calls.length === 0)).toBe(true);
    });

    it("grava sobre a revisão conferida e busca a nova, com autor diferente do da aba", async () => {
        const { actions, snapshot } = render({ teamId: "team-1" });
        await actions.importStatement(draft);
        const [params, teamId] = api.save.mock.calls[0];
        expect(params).toMatchObject({ revision: 7, clientId: "tab:import" });
        expect(teamId).toBe("team-1");
        expect(snapshot.categories.find((item) => item.id === params.defaults.incomeCategoryId)?.type).toBe("income");
        expect(snapshot.categories.find((item) => item.id === params.defaults.expenseCategoryId)?.type).toBe("expense");
        expect(snapshot.beneficiaries.some((item) => item.id === params.defaults.beneficiaryId)).toBe(true);
        expect(api.publish).toHaveBeenCalledWith("owner", 8, "tab:import");
        expect(refresh).toHaveBeenCalledWith(8, "statement-import", "tab:import");
    });

    it("não reenvia a importação num conflito: atualiza e devolve o erro para nova conferência", async () => {
        api.save.mockRejectedValue(new FinanceRevisionConflictError(12));
        await expect(render().actions.importStatement(draft)).rejects.toThrow("conflict");
        expect(api.save).toHaveBeenCalledTimes(1);
        expect(refresh).toHaveBeenCalledWith(12, "statement-import-conflict", null);
    });

    it("repete o desfazer uma vez sobre a revisão atual", async () => {
        api.undo.mockRejectedValueOnce(new FinanceRevisionConflictError(12));
        await expect(render().actions.undoStatementImport("b1")).resolves.toMatchObject({ removed: 1 });
        expect(api.undo.mock.calls.map(([params]) => params.revision)).toEqual([7, 12]);
        api.undo.mockReset().mockRejectedValue(new FinanceRevisionConflictError(13));
        await expect(render().actions.undoStatementImport("b1")).rejects.toThrow("conflict");
        expect(api.undo).toHaveBeenCalledTimes(2);
    });
});
