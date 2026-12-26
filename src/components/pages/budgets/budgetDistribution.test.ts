import { describe, expect, it } from "vitest";
import { SAMPLE_BUDGETS_OVERVIEW, SAMPLE_BUDGET_NAME_BY_ID } from "../../../stories/mocks/sampleBudgets";
import { SAMPLE_SNAPSHOT } from "../../../stories/mocks/sampleFinance";
import { buildBudgetDistribution } from "./budgetDistribution";

describe("buildBudgetDistribution", () => {
    it("conta cada despesa uma vez e fecha com os totais do orçamento", () => {
        const result = buildBudgetDistribution(SAMPLE_BUDGETS_OVERVIEW, SAMPLE_SNAPSHOT.transactionGroups, SAMPLE_BUDGET_NAME_BY_ID, () => "red");
        const ids = [...result.covered, ...result.outside].map((item) => item.id);

        expect(ids.length).toBeGreaterThan(0);
        expect(new Set(ids).size).toBe(ids.length);
        expect(result.coveredTotal).toBeCloseTo(SAMPLE_BUDGETS_OVERVIEW.projected, 2);
        expect(result.outsideTotal).toBeCloseTo(SAMPLE_BUDGETS_OVERVIEW.unbudgetedProjected, 2);
        expect(result.unused).toBe(SAMPLE_BUDGETS_OVERVIEW.remainingInCaps);
    });
});
