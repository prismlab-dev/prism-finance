import { expect, it, vi } from "vitest";
import { signOutSupabase } from "./authService";

const signOut = vi.fn(async (_options?: { scope?: string }) => ({ error: null }));
vi.mock("../supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { signOut } }) }));

it("sai só deste dispositivo", async () => {
    await signOutSupabase();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
});
