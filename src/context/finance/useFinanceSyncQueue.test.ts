import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FinanceRevisionConflictError } from "../../supabase/finance";
import { mergeSupabaseFinanceData } from "./financeSyncMerge";
import { fixtureSnapshot, fixtureWallet } from "./financeTestFixtures";
import { financeSyncHookHarness as harness } from "./financeSyncHookTestHarness";
import { readPendingFinanceSync } from "./pendingFinanceSyncStorage";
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
