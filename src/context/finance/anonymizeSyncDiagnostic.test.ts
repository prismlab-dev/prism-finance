import { describe, expect, it } from "vitest";
import { anonymizeSyncDiagnostic } from "./anonymizeSyncDiagnostic";

describe("anonymizeSyncDiagnostic", () => {
    it("troca textos e valores mantendo as relações", () => {
        const diagnostic = {
            userId: "u1",
            changes: {
                upserts: {
                    transactions: [
                        { id: "t1", description: "Mercado", amount: "100", status: "paid", scheduled_date: "2026-11-01" },
                        { id: "t2", description: "Feira", amount: 50, category_id: "c1" },
                        { id: "t3", description: "Mercado", amount: 0 },
                    ],
                },
            },
            recentActions: [{ detail: "button Mercado R$ 1.234,56" }],
            error: { message: "falhou em Feira" },
        };

        const result = anonymizeSyncDiagnostic(diagnostic, undefined, 2);
        const [t1, t2, t3] = result.changes.upserts.transactions;

        expect([t1.description, t2.description, t3.description]).toEqual(["texto_1", "texto_2", "texto_1"]);
        expect([t1.amount, t2.amount, t3.amount]).toEqual([200, 100, 0]);
        expect(t1).toMatchObject({ id: "t1", status: "paid", scheduled_date: "2026-11-01" });
        expect(result.userId).toBe("u1");
        expect(result.recentActions[0].detail).toBe("button texto_1 R$ ***");
        expect(result.error.message).toBe("falhou em texto_2");
        expect(JSON.stringify(result)).not.toMatch(/Mercado|Feira|1\.234/);
    });

    it("esconde nomes que só aparecem no estado local e nos campos aninhados", () => {
        const result = anonymizeSyncDiagnostic(
            { recentActions: [{ detail: "button Netflix" }], changes: { rule: { text: "uber" }, removed: [{ cardName: "Nubank" }], movement: { note: "viagem" } } },
            { transactionGroups: [{ title: "Netflix" }] },
        );

        expect(JSON.stringify(result)).not.toMatch(/Netflix|uber|Nubank|viagem/);
    });
});
