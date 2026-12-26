import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WALLET } from "../financeTypes";
import type { AppUser } from "../../auth/appUser";
import {
    buildFinanceChangesPayload,
    createEmptySupabaseFinanceData,
    FinanceRevisionConflictError,
    loadSupabaseFinanceData,
    loadSupabaseFinanceIncrementally,
    saveSupabaseFinanceData,
    subscribeToFinanceRevisionChanges,
    type FinanceRevisionChange,
    type SupabaseFinanceData,
} from "../../supabase/finance";
import { loadCurrentFamilyContext } from "../../supabase/family";
import { deferred, financeSyncHookHarness as harness } from "./financeSyncHookTestHarness";
import { useFinanceStore } from "./useFinanceStore";

vi.mock("react", async (importOriginal) => {
    const { financeSyncHookHarness } = await import("./financeSyncHookTestHarness");
    return { ...await importOriginal<object>(), ...financeSyncHookHarness.hooks };
});

const user: AppUser = {
    uid: "user",
    email: "user@example.test",
    displayName: "Usuário",
    photoURL: null,
    providerData: [],
    metadata: {},
};
let activeUser = user;
vi.mock("../../hooks/useAuthListener", () => ({
    useAuthListener: () => ({ user: activeUser, loading: false, profileVersion: 0 }),
}));

vi.mock("../../supabase/finance", async (importOriginal) => ({
    ...await importOriginal<object>(),
    loadSupabaseFinanceData: vi.fn(),
    loadSupabaseFinanceIncrementally: vi.fn(),
    saveSupabaseFinanceData: vi.fn(),
    subscribeToFinanceRevisionChanges: vi.fn(),
}));
vi.mock("../../supabase/family", async (importOriginal) => ({
    ...await importOriginal<object>(),
    loadCurrentFamilyContext: vi.fn(),
}));
vi.mock("./pendingFinanceSyncStorage", () => ({
    readPendingFinanceSync: vi.fn(async () => null),
    writePendingFinanceSync: vi.fn(async () => undefined),
    removePendingFinanceSync: vi.fn(async () => undefined),
}));
vi.mock("../../lib/financeBackup", async (importOriginal) => ({
    ...await importOriginal<object>(),
    saveLocalFinanceBackup: vi.fn(async () => undefined),
}));

const familyEmpty = { family: null, sharedWishlists: [] };
const load = vi.mocked(loadSupabaseFinanceData);
const save = vi.mocked(saveSupabaseFinanceData);
let notifyRealtime: (change: FinanceRevisionChange) => void;

function walletData(initialBalance: number): SupabaseFinanceData {
    return {
        ...createEmptySupabaseFinanceData(),
        wallets: [{ ...DEFAULT_WALLET, initialBalance, balance: initialBalance }],
        favoriteWalletId: DEFAULT_WALLET.id,
    };
}

function renderStore() {
    return harness.render(() => useFinanceStore());
}

async function waitForStore() {
    return vi.waitFor(() => {
        const store = renderStore();
        expect(store.loading).toBe(false);
        return store;
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    activeUser = user;
    vi.stubGlobal("window", new EventTarget());
    vi.mocked(loadCurrentFamilyContext).mockResolvedValue(familyEmpty);
    vi.mocked(subscribeToFinanceRevisionChanges).mockImplementation((_userId, callback) => {
        notifyRealtime = callback;
        return () => undefined;
    });
});

afterEach(() => {
    harness.unmount();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("sincronização pelo store financeiro", () => {
    it("bloqueia edições após abrir offline sem fila e envia o ajuste depois de tentar novamente", async () => {
        const remote = { data: walletData(100), revision: 7, tombstones: [] };
        load.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(remote);
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const acceptingCommit = vi.fn();
        save.mockImplementation(async (request) => {
            if (request.baseRevision !== remote.revision) throw new FinanceRevisionConflictError(remote.revision);
            const changes = buildFinanceChangesPayload(request.userId, request.baseData, request.financeData);
            acceptingCommit(changes.upserts.wallets);
            return { revision: 8, data: walletData(100) };
        });

        renderStore();
        const offline = await vi.waitFor(() => {
            const value = renderStore();
            expect(value.sync.loadError).not.toBeNull();
            return value;
        });
        await expect(offline.setStartBalance(DEFAULT_WALLET.id, 250)).rejects.toThrow();
        expect(save).not.toHaveBeenCalled();

        offline.sync.retryLoad();
        const store = await vi.waitFor(() => {
            const value = renderStore();
            expect(value.loading).toBe(false);
            expect(value.sync.loadError).toBeNull();
            return value;
        });
        await store.setStartBalance(DEFAULT_WALLET.id, 250);
        await vi.waitFor(() => expect(acceptingCommit).toHaveBeenCalledTimes(1));

        expect(acceptingCommit).toHaveBeenCalledWith([
            expect.objectContaining({ id: DEFAULT_WALLET.id, initial_balance: 250 }),
        ]);
    });

    it("mantém a revisão recebida em tempo real durante a leitura da família no boot", async () => {
        const family = deferred<typeof familyEmpty>();
        vi.mocked(loadCurrentFamilyContext).mockReturnValue(family.promise);
        load.mockResolvedValueOnce({ revision: 7, data: walletData(100), tombstones: [] })
            .mockResolvedValue({ revision: 8, data: walletData(250), tombstones: [] });

        renderStore();
        await vi.waitFor(() => {
            renderStore();
            expect(loadCurrentFamilyContext).toHaveBeenCalledTimes(1);
        });
        notifyRealtime({ revision: 8, updatedAt: "2026-01-01T00:00:00Z", updatedBy: "outra-aba" });
        await vi.waitFor(() => expect(renderStore().wallets[0].initialBalance).toBe(250));
        family.resolve(familyEmpty);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        expect(renderStore().wallets[0].initialBalance).toBe(250);
    });

    it("recupera uma revisão externa recebida enquanto a gravação local ainda aguarda resposta", async () => {
        const firstRemote = { revision: 7, data: walletData(100), tombstones: [] };
        const nextRemote = { revision: 9, data: walletData(450), tombstones: [] };
        load.mockResolvedValueOnce(firstRemote).mockResolvedValue(nextRemote);
        vi.mocked(loadSupabaseFinanceIncrementally).mockResolvedValue({
            data: nextRemote.data, revision: 9, requiresFullReload: false,
        });
        const commit = deferred<{ revision: number; data: SupabaseFinanceData }>();
        save.mockReturnValue(commit.promise);
        renderStore();
        const store = await waitForStore();
        await store.setStartBalance(DEFAULT_WALLET.id, 250);
        await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        renderStore();

        notifyRealtime({ revision: 9, updatedAt: "2026-01-01T00:00:00Z", updatedBy: "outra-aba" });
        commit.resolve({ revision: 8, data: walletData(250) });
        await vi.waitFor(() => expect(renderStore().sync.status).toBe("synced"));
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        expect(renderStore().wallets[0].initialBalance).toBe(450);
    });

    it("descarta a resposta incremental da conta anterior depois de trocar de conta", async () => {
        const oldAccountUpdate = deferred<Awaited<ReturnType<typeof loadSupabaseFinanceIncrementally>>>();
        const newUser = { ...user, uid: "outra-conta", email: "outra@example.test" };
        load.mockImplementation(async (userId) => userId === newUser.uid
            ? { revision: 2, data: walletData(200), tombstones: [] }
            : { revision: 7, data: walletData(100), tombstones: [] });
        const incremental = vi.mocked(loadSupabaseFinanceIncrementally);
        incremental.mockReturnValue(oldAccountUpdate.promise);

        renderStore();
        await waitForStore();
        notifyRealtime({ revision: 8, updatedAt: "2026-01-01T00:00:00Z", updatedBy: "outra-aba" });
        await vi.waitFor(() => expect(incremental).toHaveBeenCalledTimes(1));

        activeUser = newUser;
        renderStore();
        await vi.waitFor(() => {
            const store = renderStore();
            expect(store.loading).toBe(false);
            expect(store.wallets[0].initialBalance).toBe(200);
        });

        oldAccountUpdate.resolve({ revision: 8, data: walletData(450), requiresFullReload: false });
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        expect(renderStore().wallets[0].initialBalance).toBe(200);
    });
});
