import { describe, expect, it } from "vitest";
import { normalizeFinanceSnapshot } from "../context/finance/financeCore";
import { buildFinanceBackupFile, parseFinanceBackupFile } from "./financeBackup";

const finance = normalizeFinanceSnapshot(null, null).snapshot;
const backup = buildFinanceBackupFile({ uid: "usuario", finance });

describe("parseFinanceBackupFile", () => {
    it("aceita um backup gerado pelo app com uma lista de transações vazia", () => {
        expect(parseFinanceBackupFile(backup)).toEqual(backup);
        expect(backup.stats.transactions).toBe(0);
    });

    it.each(["transações", { length: 1 }])("rejeita uma coleção que imita uma lista (%j)", (transactions) => {
        const invalidBackup = { ...backup, finance: { ...finance, transactions } };
        expect(() => parseFinanceBackupFile(invalidBackup)).toThrow("coleção de dados inválida");
    });
});
