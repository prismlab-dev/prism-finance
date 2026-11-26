import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseFinanceSaveResult } from "../../supabase/finance";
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

});
