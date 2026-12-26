import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { CategoryIconPicker } from "../../common/CategoryIconPicker";
import { SHEET_TRIGGER_CLASS, SheetGroup, SheetRow } from "../../transactions/TransactionSheet";
import { BudgetIconTile } from "./BudgetIconTile";

interface BudgetIconFieldProps {
    /** Ícone escolhido; undefined segue as regras. */
    value: string | undefined;
    ruleIconName: string;
    color: string | null;
    onChange: (iconName: string | undefined) => void;
}

export function BudgetIconField({ value, ruleIconName, color, onChange }: BudgetIconFieldProps) {
    const [isOpen, setIsOpen] = useState(false);
    const select = (iconName: string | undefined) => {
        onChange(iconName);
        setIsOpen(false);
    };

    return (
        <div className="shrink-0">
            <SheetGroup title="Aparência">
                <SheetRow label="Ícone">
                    <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)} className={`${SHEET_TRIGGER_CLASS} gap-2.5`}>
                        <span className="flex items-center gap-2.5">
                            <BudgetIconTile iconName={value ?? ruleIconName} color={color} />
                            {value ? "Escolhido" : "Das regras"}
                        </span>
                        {isOpen ? <ChevronDown size={14} className="text-white/40" /> : <ChevronRight size={14} className="text-white/40" />}
                    </button>
                </SheetRow>
                {isOpen ? (
                    // Enter na busca de ícones não salva o orçamento.
                    <div className="flex flex-col items-start gap-2 p-2" onKeyDown={(event) => event.key === "Enter" && event.target instanceof HTMLInputElement && event.preventDefault()}>
                        <button
                            type="button"
                            aria-pressed={!value}
                            onClick={() => select(undefined)}
                            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${value ? "border-white/[0.08] text-white/60 hover:border-white/[0.18] hover:text-white" : "border-accent/40 text-white"}`}
                        >
                            Das regras
                        </button>
                        <div className="w-full">
                            <CategoryIconPicker value={value ?? ruleIconName} categoryType="expense" onChange={select} color={color ?? undefined} />
                        </div>
                    </div>
                ) : null}
            </SheetGroup>
        </div>
    );
}
