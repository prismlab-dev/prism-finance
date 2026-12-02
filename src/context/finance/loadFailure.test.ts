import { describe, expect, it } from "vitest";
import { assertSnapshotLoaded, shouldBlockOnLoadFailure } from "./loadFailure";

describe("falha na carga inicial", () => {
    it("bloqueia quando não há dados locais pendentes", () => {
        expect(shouldBlockOnLoadFailure(false)).toBe(true);
    });

    it("não bloqueia quando há dados locais pendentes a reenviar", () => {
        expect(shouldBlockOnLoadFailure(true)).toBe(false);
    });

    it("rejeita gravações enquanto houver erro de carga", () => {
        expect(() => assertSnapshotLoaded("falhou")).toThrow("ainda não foram carregados");
        expect(() => assertSnapshotLoaded(null)).not.toThrow();
    });
});
