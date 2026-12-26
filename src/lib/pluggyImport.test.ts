import { describe, expect, it } from "vitest";
import { extractPluggyItemIds, pluggyBankName, suggestPluggyTarget, toPluggyStatementRows, type PluggyAccount, type PluggyTransaction } from "./pluggyImport";

const bank: PluggyAccount = { id: "a", type: "BANK", name: "Conta", number: "1", balance: 0 };
const item = (id: string, over: Partial<PluggyTransaction> = {}): PluggyTransaction => ({
    id, date: "2026-12-10T00:00:00.000Z", description: id, amount: -50, type: "DEBIT", status: "POSTED", ...over,
});

describe("apoio à importação", () => {
    it("sugere pelo nome do banco e não chuta em empate", () => {
        const account = { ...bank, name: "Conta Corrente", bank: "Nubank" };
        expect(suggestPluggyTarget(account, [{ id: "1", name: "Inter" }, { id: "2", name: "Nubank" }])).toBe("2");
        expect(suggestPluggyTarget(account, [{ id: "1", name: "Nubank PF" }, { id: "2", name: "Nubank PJ" }])).toBe("");
    });

    it("reconhece o banco escrito junto ou separado", () => {
        const account = { ...bank, name: "C6 BANK", bank: "MeuPluggy" };
        expect(suggestPluggyTarget(account, [{ id: "1", name: "CDI" }, { id: "2", name: "C6Bank" }])).toBe("2");
        expect(pluggyBankName(account)).toBe("C6 BANK");
    });

    it("extrai os IDs do texto colado e monta as linhas do extrato", () => {
        const a = "11111111-1111-1111-1111-111111111111";
        const b = "22222222-2222-2222-2222-222222222222";
        expect(extractPluggyItemIds(`Inter ${a}\nNubank ${b.toUpperCase()} ${a}`, b)).toEqual([a]);
        expect(toPluggyStatementRows([item("x"), item("y", { status: "PENDING" })])).toEqual([{ date: "2026-12-10", amount: -50, description: "x" }]);
    });
});
