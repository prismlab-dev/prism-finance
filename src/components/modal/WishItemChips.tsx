import type { WishItemPriority } from "../../context/FinanceContext";
import { getWishItemPriorityMeta, WISH_ITEM_PRIORITY_OPTIONS } from "../../lib/wishlistPriority";
import { SingleSelectCombobox } from "../transactions/SingleSelectCombobox";
import { CategoryOptionContent } from "../transactions/TransactionFormParts";
import { SHEET_CHIP_CLASS } from "../transactions/TransactionSheet";
import { useGoalCategoryOptions } from "./useGoalCategoryOptions";

const PRIORITY_OPTIONS = WISH_ITEM_PRIORITY_OPTIONS.map((option) => ({ id: String(option.value), label: option.label, searchText: option.label, color: option.color }));

function PriorityDot({ color }: { color: string }) {
    return <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />;
}

interface WishItemChipsProps {
    priority: WishItemPriority;
    onPriorityChange: (priority: WishItemPriority) => void;
    categoryId: string;
    onCategoryChange: (categoryId: string) => void;
}

/** Prioridade e categoria em pílulas embaixo do valor. */
export function WishItemChips({ priority, onPriorityChange, categoryId, onCategoryChange }: WishItemChipsProps) {
    const categoryOptions = useGoalCategoryOptions();
    const priorityMeta = getWishItemPriorityMeta(priority);
    const category = categoryOptions.find((option) => option.id === categoryId);

    return (
        <div className="flex shrink-0 flex-wrap gap-2">
            <SingleSelectCombobox
                hideLabel
                hideIndicator
                disableSearch
                overlayWidth={180}
                label={`Prioridade: ${priorityMeta.label}`}
                value={String(priority)}
                placeholder="Prioridade"
                emptyMessage=""
                options={PRIORITY_OPTIONS}
                onChange={(value) => onPriorityChange(getWishItemPriorityMeta(value).value)}
                triggerClassName={`${SHEET_CHIP_CLASS} text-white/85`}
                renderSelectedContent={(option) => (
                    <span className="flex items-center gap-1.5">
                        <PriorityDot color={option.color} />
                        Prioridade {option.label.toLowerCase()}
                    </span>
                )}
                renderOptionContent={(option) => (
                    <span className="flex items-center gap-2">
                        <PriorityDot color={option.color} />
                        {option.label}
                    </span>
                )}
            />
            <SingleSelectCombobox
                hideLabel
                hideIndicator
                overlayWidth={280}
                label={`Categoria: ${category?.path ?? "nenhuma"}`}
                value={categoryId}
                placeholder="Selecione uma categoria"
                emptyMessage="Nenhuma categoria disponível."
                options={categoryOptions}
                onChange={onCategoryChange}
                triggerClassName={`${SHEET_CHIP_CLASS} max-w-full text-white/85`}
                renderSelectedContent={(option) => <span className="block truncate">{option.path}</span>}
                renderOptionContent={(option) => <CategoryOptionContent option={option} />}
            />
        </div>
    );
}
