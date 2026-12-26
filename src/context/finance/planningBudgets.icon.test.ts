import { describe, expect, it } from "vitest";
import { normalizePlanningBudgets } from "./planningBudgets";

const budget = { id: "b1", name: "Mercado", include: [{ kind: "category", categoryId: "food" }], exclude: [], amount: 300, alertPercent: 80, createdAt: "2026-01-01T00:00:00.000Z" };

describe("normalizePlanningBudgets: ícone", () => {
    it("preserva o ícone escolhido, inclusive os de coleção", () => {
        expect(normalizePlanningBudgets([{ ...budget, icon: "ferris-wheel" }])[0].icon).toBe("ferris-wheel");
        expect(normalizePlanningBudgets([{ ...budget, icon: "vadivam:house" }])[0].icon).toBe("vadivam:house");
    });

    it("não cria o campo quando não há escolha ou o valor é inválido", () => {
        for (const icon of [undefined, "", 42, null]) {
            expect(normalizePlanningBudgets([{ ...budget, icon }])[0]).not.toHaveProperty("icon");
        }
    });
});
