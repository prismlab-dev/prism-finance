import { beforeEach, describe, expect, it, vi } from "vitest";
import { consumePostLoginPath, resolveInternalPath, savePostLoginPath } from "./postLoginRedirect";

const ORIGIN = "https://app.test";

function stubSessionStorage() {
    const data = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
    });
}

describe("resolveInternalPath", () => {
    it("aceita caminhos do próprio app com query e hash", () => {
        expect(resolveInternalPath("/transactions?id=abc#x", ORIGIN)).toBe("/transactions?id=abc#x");
        expect(resolveInternalPath("/orcamentos/123", ORIGIN)).toBe("/orcamentos/123");
    });

    it("rejeita open redirect e destinos sem sentido", () => {
        for (const value of ["//evil.test/x", "/\\evil.test", "https://evil.test/x", "javascript:alert(1)", "home", "", "/", null, undefined]) {
            expect(resolveInternalPath(value, ORIGIN)).toBeNull();
        }
    });
});

describe("destino pós-login", () => {
    beforeEach(stubSessionStorage);

    it("guarda o destino validado e devolve uma única vez", () => {
        savePostLoginPath("/transactions?id=abc", ORIGIN);
        expect(consumePostLoginPath(ORIGIN)).toBe("/transactions?id=abc");
        expect(consumePostLoginPath(ORIGIN)).toBeNull();
    });

    it("não guarda destino externo", () => {
        savePostLoginPath("//evil.test", ORIGIN);
        expect(consumePostLoginPath(ORIGIN)).toBeNull();
    });

    it("revalida o valor armazenado ao consumir", () => {
        sessionStorage.setItem("prism:post-login-path", "https://evil.test");
        expect(consumePostLoginPath(ORIGIN)).toBeNull();
    });
});
