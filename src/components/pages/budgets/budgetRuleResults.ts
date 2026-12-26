import type { PlanningBudgetRule, PlanningBudgetRuleKind } from "../../../context/FinanceContext";
import { normalizeComparisonText } from "../../../context/finance/helpers";
import { getBudgetRuleKey } from "../../../context/finance/planningBudgets";
import { BUDGET_RULE_KIND_BY_ID, BUDGET_RULE_KINDS, type BudgetRuleOptions } from "./budgetRuleOptions";

export interface BudgetRuleResult {
    id: string;
    rule: PlanningBudgetRule;
    kind: PlanningBudgetRuleKind;
    label: string;
    context: string | null;
    isSubcategory: boolean;
    groupLabel: string;
}

/** Regras ainda livres que casam com a busca; o texto digitado vira uma regra de descrição. */
export function buildBudgetRuleResults(options: BudgetRuleOptions, usedRuleKeys: Set<string>, query: string): BudgetRuleResult[] {
    const normalizedQuery = normalizeComparisonText(query.trim());
    const results: BudgetRuleResult[] = [];

    for (const { kind, groupLabel } of BUDGET_RULE_KINDS) {
        if (kind === "text") continue;

        for (const option of options[kind]) {
            // O nome do grupo entra na busca: digitar "cartão" lista os cartões.
            if (usedRuleKeys.has(option.id) || (normalizedQuery && !normalizeComparisonText(`${option.searchText} ${groupLabel}`).includes(normalizedQuery))) continue;
            results.push({ ...option, kind, groupLabel });
        }
    }

    const text = query.trim();
    const textRule: PlanningBudgetRule = { kind: "text", text };
    if (text && !usedRuleKeys.has(getBudgetRuleKey(textRule))) {
        results.push({ id: getBudgetRuleKey(textRule), rule: textRule, kind: "text", label: `Descrição contém “${text}”`, context: null, isSubcategory: false, groupLabel: BUDGET_RULE_KIND_BY_ID.text.groupLabel });
    }

    return results;
}
