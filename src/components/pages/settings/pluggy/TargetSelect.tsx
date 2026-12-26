import { SingleSelectCombobox } from "../../../transactions/SingleSelectCombobox";
import { SHEET_CHIP_CLASS } from "../../../transactions/TransactionSheet";
import type { PluggyAccount } from "../../../../lib/pluggyImport";

interface TargetSelectProps {
    account: PluggyAccount;
    targets: { id: string; name: string }[];
    value: string;
    onChange: (targetId: string) => void;
}

export function TargetSelect({ account, targets, value, onChange }: TargetSelectProps) {
    const isCard = account.type === "CREDIT";
    const label = isCard ? "Escolher cartão" : "Escolher carteira";

    return (
        <SingleSelectCombobox
            hideLabel
            label={label}
            value={value}
            placeholder={label}
            emptyMessage={isCard ? "Nenhum cartão ativo." : "Nenhuma carteira ativa."}
            options={targets.map((target) => ({ id: target.id, label: target.name, searchText: target.name }))}
            onChange={onChange}
            triggerClassName={`${SHEET_CHIP_CLASS} ${value ? "border-accent/40! text-white!" : "border-amber-300/40! text-amber-200!"}`}
            overlayWidth={220}
            renderOptionContent={(option) => <span className="truncate text-sm text-white">{option.label}</span>}
        />
    );
}
