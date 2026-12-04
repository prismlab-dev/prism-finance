import { describe, expect, it, vi } from "vitest";
import { buildTransactionLink, getPageFromPathname, readTransactionLinkParams } from "./PageContext";

describe("readTransactionLinkParams", () => {
    it("mantém o id e o mês de um link válido", () => {
        expect(readTransactionLinkParams("?transacao=tx-1&mes=2026-11")).toEqual({ transactionId: "tx-1", selectedMonth: "2026-11" });
    });

    it.each(["2026-13", "2026-2", "0099-01", "inválido"])("ignora o mês inválido %s e preserva o id", (month) => {
        const params = new URLSearchParams({ transacao: "tx-1", mes: month });
        expect(readTransactionLinkParams(params.toString())).toEqual({ transactionId: "tx-1", selectedMonth: undefined });
    });

    it("o link da despesa da equipe leva ao mês da despesa", () => {
        vi.stubGlobal("window", { location: { origin: "https://app.test" } });
        const link = new URL(buildTransactionLink({ id: "tx-1", date: "2025-03-15", type: "spending" }, true));
        expect(link.pathname).toBe("/equipe/transacoes");
        expect(readTransactionLinkParams(link.search)).toEqual({ transactionId: "tx-1", selectedMonth: "2025-03" });
        vi.unstubAllGlobals();
    });
});

describe("getPageFromPathname", () => {
    it("a página de uma meta continua em Metas", () => {
        expect(getPageFromPathname("/metas/goal-1")).toBe("goals");
        expect(getPageFromPathname("/goals/goal-1")).toBe("goals");
    });
});
