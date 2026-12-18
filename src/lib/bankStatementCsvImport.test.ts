import { describe, expect, it } from "vitest";
import { parseBankStatementCsv, toStatementImportRows } from "./bankStatementCsvImport";

const HEADER = "Data Lançamento,Data Contábil,Título,Descrição,Entrada(R$),Saída(R$)";

describe("toStatementImportRows", () => {
    it("usa o sinal para entrada e saída e mantém linhas idênticas", () => {
        const parsed = parseBankStatementCsv([
            HEADER,
            '05/03/2026,05/03/2026,Pix recebido,Empresa,"7.800,00",',
            '10/03/2026,10/03/2026,Compra no débito,Padaria,,"18,90"',
            '10/03/2026,10/03/2026,Compra no débito,Padaria,,"18,90"',
        ].join("\n"));
        expect(toStatementImportRows(parsed.transactions)).toEqual([
            { date: "2026-03-05", amount: 7800, description: "Pix recebido - Empresa" },
            { date: "2026-03-10", amount: -18.9, description: "Compra no débito - Padaria" },
            { date: "2026-03-10", amount: -18.9, description: "Compra no débito - Padaria" },
        ]);
    });

    it("descarta no arquivo o que o servidor recusaria, para uma linha ruim não barrar as outras", () => {
        const parsed = parseBankStatementCsv([
            HEADER,
            '10/03/2026,10/03/2026,Ajuste,Centavo quebrado,,"0,001"',
            `11/03/2026,11/03/2026,${"a".repeat(1200)},,,"1,005"`,
        ].join("\n"));
        const [row] = toStatementImportRows(parsed.transactions);
        expect(parsed.skippedRows).toHaveLength(1);
        expect(row.description).toHaveLength(1000);
        expect(Math.abs(row.amount * 100 - Math.round(row.amount * 100))).toBeLessThan(1e-9);
    });
});
