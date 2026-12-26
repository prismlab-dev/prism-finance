import { useMemo } from "react";
import type { PlanningBudgetRule } from "../../../context/FinanceContext";
import { getBudgetRuleKey } from "../../../context/finance/planningBudgets";
import { SheetGroup } from "../../transactions/TransactionSheet";
import type { BudgetRuleLabelResolver, BudgetRuleOptions } from "./budgetRuleOptions";
import { BudgetRuleRow } from "./BudgetRuleRow";

export type BudgetRuleTone = "include" | "exclude";

interface BudgetRuleFieldProps {
    include: PlanningBudgetRule[];
    exclude: PlanningBudgetRule[];
    options: BudgetRuleOptions;
    labelOf: BudgetRuleLabelResolver;
    /** Marca a linha "Entram" quando o salvamento falha por falta de regra. */
    invalid?: boolean;
    onAdd: (tone: BudgetRuleTone, rule: PlanningBudgetRule) => void;
    onRemove: (tone: BudgetRuleTone, rule: PlanningBudgetRule) => void;
}

export function BudgetRuleField({ include, exclude, options, labelOf, invalid = false, onAdd, onRemove }: BudgetRuleFieldProps) {
    const usedRuleKeys = useMemo(() => new Set([...include, ...exclude].map(getBudgetRuleKey)), [exclude, include]);
    const shared = { options, labelOf, usedRuleKeys, onAdd, onRemove };

    return (
        <div className="shrink-0">
            <SheetGroup title="Quais despesas entram">
                <BudgetRuleRow {...shared} tone="include" rules={include} invalid={invalid} />
                <BudgetRuleRow {...shared} tone="exclude" rules={exclude} />
            </SheetGroup>
        </div>
    );
}
