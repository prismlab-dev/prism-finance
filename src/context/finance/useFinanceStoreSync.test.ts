import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WALLET } from "../financeTypes";
import type { AppUser } from "../../auth/appUser";
import {
    createEmptySupabaseFinanceData,
    loadSupabaseFinanceData,
    loadSupabaseFinanceIncrementally,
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
