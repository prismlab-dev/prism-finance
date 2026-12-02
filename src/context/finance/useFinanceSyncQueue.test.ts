import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    buildFinanceChangesPayload,
    FinanceRevisionConflictError,
    type SupabaseFinanceSaveResult,
} from "../../supabase/finance";
import { fromWalletRow } from "../../supabase/finance/financeRowMappers";
import type { WalletRow } from "../../supabase/finance/financeTables";
import { mergeSupabaseFinanceData } from "./financeSyncMerge";
import { fixtureSnapshot, fixtureWallet } from "./financeTestFixtures";
import { deferred, financeSyncHookHarness as harness } from "./financeSyncHookTestHarness";
import { readPendingFinanceSync, writePendingFinanceSync } from "./pendingFinanceSyncStorage";
import { useFinanceSyncQueue } from "./useFinanceSyncQueue";

vi.mock("react", async (importOriginal) => {
    const { financeSyncHookHarness } = await import("./financeSyncHookTestHarness");
    return { ...await importOriginal<object>(), ...financeSyncHookHarness.hooks };
});

vi.mock("./pendingFinanceSyncStorage", () => ({
    readPendingFinanceSync: vi.fn(),
    removePendingFinanceSync: vi.fn(async () => undefined),
    writePendingFinanceSync: vi.fn(async () => undefined),
}));

const baseData = { ...fixtureSnapshot([], []), creditCards: [], favoriteWalletId: fixtureWallet.id };
const renamedData = { ...baseData, wallets: [{ ...fixtureWallet, name: "Primeira edição" }] };

function queueParams() {
    return {
        userId: "conta-a",
        clientId: "aba",
        saveFinanceData: vi.fn<Parameters<typeof useFinanceSyncQueue>[0]["saveFinanceData"]>(),
        loadFinanceData: vi.fn<Parameters<typeof useFinanceSyncQueue>[0]["loadFinanceData"]>(),
        mergeFinanceData: mergeSupabaseFinanceData,
        onSyncAccepted: vi.fn(),
        onConflictMerged: vi.fn(),
        backupPendingData: vi.fn(async () => undefined),
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("window", new EventTarget());
    vi.mocked(readPendingFinanceSync).mockResolvedValue(null);
});

afterEach(() => {
    harness.unmount();
    vi.unstubAllGlobals();
});

describe("fila de sincronização financeira", () => {
    it("preserva uma reversão feita enquanto a edição anterior confirma", async () => {
        const params = queueParams();
        const firstCommit = deferred<SupabaseFinanceSaveResult>();
        let server: SupabaseFinanceSaveResult = { revision: 7, data: baseData };
        params.saveFinanceData.mockReturnValueOnce(firstCommit.promise).mockImplementation(async (request) => {
            if (request.baseRevision !== server.revision) throw new FinanceRevisionConflictError(server.revision);
            const changes = buildFinanceChangesPayload(params.userId, request.baseData, request.financeData);
            const walletRows = changes.upserts.wallets as WalletRow[];
            server = {
                revision: server.revision + 1,
                data: walletRows.length ? { ...server.data, wallets: walletRows.map(fromWalletRow) } : server.data,
            };
            return server;
        });
        params.loadFinanceData.mockImplementation(async () => ({ ...server, tombstones: [] }));
        const render = () => harness.render(() => useFinanceSyncQueue(params));
        render();
        const queue = await vi.waitFor(() => {
            const value = render();
            expect(value.hydratedUserId).toBe(params.userId);
            return value;
        });

        queue.enqueueSync(renamedData, { baseRevision: 7, baseData });
        await vi.waitFor(() => expect(params.saveFinanceData).toHaveBeenCalledTimes(1));
        queue.enqueueSync(baseData, { baseRevision: 7, baseData });
        await vi.waitFor(() => expect(writePendingFinanceSync).toHaveBeenCalledTimes(2));
        server = { revision: 8, data: renamedData };
        firstCommit.resolve(server);
        await vi.waitFor(() => expect(params.onSyncAccepted).toHaveBeenCalledTimes(1));

        expect(server.data.wallets[0].name).toBe(fixtureWallet.name);
    });

    it("isola uma fila offline na troca direta de conta", async () => {
        const params = queueParams();
        const firstCommit = deferred<SupabaseFinanceSaveResult>();
        params.saveFinanceData.mockReturnValue(firstCommit.promise);
        const render = () => harness.render(() => useFinanceSyncQueue(params));
        render();
        const originalQueue = await vi.waitFor(() => {
            const value = render();
            expect(value.hydratedUserId).toBe("conta-a");
            return value;
        });
        originalQueue.enqueueSync(renamedData, { baseRevision: 7, baseData });
        await vi.waitFor(() => expect(params.saveFinanceData).toHaveBeenCalledTimes(1));

        params.userId = "conta-b";
        render();
        const nextQueue = await vi.waitFor(() => {
            const value = render();
            expect(value.hydratedUserId).toBe("conta-b");
            return value;
        });
        nextQueue.retrySync();
        await Promise.resolve();
        expect(vi.mocked(writePendingFinanceSync).mock.calls.map(([userId]) => userId)).not.toContain("conta-b");
        expect(nextQueue.getPendingSyncData()).toBeNull();
    });

    it("não recria uma carteira apagada depois de um commit cuja resposta se perdeu", async () => {
        const params = queueParams();
        const withoutWallet = { ...baseData, wallets: [], favoriteWalletId: null };
        vi.mocked(readPendingFinanceSync).mockResolvedValue({
            queuedAt: "2026-01-01T00:00:00.000Z",
            baseRevision: 7,
            baseData: withoutWallet,
            targetData: baseData,
        });
        params.saveFinanceData.mockRejectedValueOnce(new FinanceRevisionConflictError(9))
            .mockImplementation(async (request) => ({ revision: 10, data: request.financeData }));
        params.loadFinanceData.mockResolvedValue({
            revision: 9,
            data: withoutWallet,
            tombstones: [{
                entity_type: "wallet",
                entity_id: fixtureWallet.id,
                related_id: "",
                version: 9,
                deleted_at: "2026-01-01T00:01:00.000Z",
                deleted_by: "outra-aba",
            }],
        });
        const render = () => harness.render(() => useFinanceSyncQueue(params));
        render();
        const queue = await vi.waitFor(() => {
            const value = render();
            expect(value.hydratedUserId).toBe(params.userId);
            return value;
        });
        queue.retrySync();
        await vi.waitFor(() => expect(render().status).toBe("synced"));

        const retries = params.saveFinanceData.mock.calls.slice(1);
        expect(retries.flatMap(([request]) => request.financeData.wallets.map((wallet) => wallet.id))).not.toContain(fixtureWallet.id);
    });
});
