import { Goal } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useFinanceWishItems } from "../../context/FinanceContext";
import { eligibleGoalsForWallets } from "../../context/finance/goals/goalDeductionNotices";
import { SingleSelectCombobox, type ComboboxOptionBase } from "./SingleSelectCombobox";
import { TransactionFieldIcon } from "./TransactionFieldIcon";
import { FIELD_ICON_TRIGGER_CLASS } from "./transactionForm.constants";

const NO_GOAL_ID = "none";

interface TransactionGoalFieldProps {
    /** Carteiras de origem e destino da transação. */
    walletIds: (string | null | undefined)[];
    value: string;
    onChange: (goalId: string) => void;
    /** Meta já gravada na transação; continua selecionável mesmo se concluída. */
    savedGoalId?: string | null;
    disabled?: boolean;
}

/** Campo "Meta": só aparece quando a carteira da transação tem metas. */
export function TransactionGoalField({ walletIds, value, onChange, savedGoalId, disabled }: TransactionGoalFieldProps) {
    const goals = useFinanceWishItems();
    const walletKey = walletIds.join("|");
    const eligible = useMemo(
        () => eligibleGoalsForWallets(goals, walletKey.split("|"), savedGoalId),
        [goals, savedGoalId, walletKey],
    );
    const options = useMemo<ComboboxOptionBase[]>(
        () => [
            { id: NO_GOAL_ID, label: "Sem meta", searchText: "sem meta nenhuma" },
            ...eligible.map((goal) => ({ id: goal.id, label: goal.description || "Sem nome", searchText: goal.description })),
        ],
        [eligible],
    );

    // Trocar a carteira invalida a meta: o banco rejeita meta de outra carteira.
    useEffect(() => {
        if (value && !eligible.some((goal) => goal.id === value)) onChange("");
    }, [eligible, onChange, value]);

    if (eligible.length === 0) return null;

    return (
        <SingleSelectCombobox
            hideLabel
            label="Meta"
            value={value || NO_GOAL_ID}
            placeholder="Sem meta"
            emptyMessage="Nenhuma meta nesta carteira."
            options={options}
            onChange={(goalId) => onChange(goalId === NO_GOAL_ID ? "" : goalId)}
            leadingIcon={<TransactionFieldIcon icon={Goal} />}
            triggerClassName={FIELD_ICON_TRIGGER_CLASS}
            renderOptionContent={(option) => <span className="truncate">{option.label}</span>}
            disabled={disabled}
        />
    );
}
