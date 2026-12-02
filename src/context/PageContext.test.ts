import { describe, expect, it } from "vitest";
import { readTransactionLinkParams } from "./PageContext";

describe("readTransactionLinkParams", () => {
    it("mantém o id e o mês de um link válido", () => {
        expect(readTransactionLinkParams("?transacao=tx-1&mes=2026-11")).toEqual({ transactionId: "tx-1", selectedMonth: "2026-11" });
    });

    it.each(["2026-13", "2026-2", "0099-01", "inválido"])("ignora o mês inválido %s e preserva o id", (month) => {
        const params = new URLSearchParams({ transacao: "tx-1", mes: month });
        expect(readTransactionLinkParams(params.toString())).toEqual({ transactionId: "tx-1", selectedMonth: undefined });
    });
});
