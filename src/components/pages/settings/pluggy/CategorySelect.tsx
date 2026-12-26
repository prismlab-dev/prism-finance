import { useMemo } from "react";
import type { Category } from "../../../../context/FinanceContext";
import { SingleSelectCombobox } from "../../../transactions/SingleSelectCombobox";
import { SHEET_TRIGGER_CLASS } from "../../../transactions/TransactionSheet";
import { CategoryOptionContent } from "../../../transactions/TransactionFormParts";

interface CategorySelectProps {
    categories: Category[];
    amount: number;
    value: string;
    onChange: (categoryId: string) => void;
}

export function CategorySelect({ categories, amount, value, onChange }: CategorySelectProps) {
    const options = useMemo(() => {
        const type = amount > 0 ? "income" : "expense";
        const usable = categories.filter((category) => category.isActive && category.type === type);
        return usable
            .filter((category) => !category.parentId)
            .flatMap((root) => [root, ...usable.filter((category) => category.parentId === root.id)])
            .map((category) => ({
                id: category.id,
                label: category.name,
                searchText: category.name,
                category,
                level: category.parentId ? (1 as const) : (0 as const),
                rootCategoryId: category.parentId ?? category.id,
                categoryId: category.id,
            }));
    }, [amount, categories]);

    return (
        <SingleSelectCombobox
            hideLabel
            label="Categoria"
            triggerClassName={SHEET_TRIGGER_CLASS}
            value={value}
            placeholder="Sem categoria"
            emptyMessage="Nenhuma categoria."
            options={options}
            onChange={onChange}
            overlayWidth={260}
            renderOptionContent={(option) => <CategoryOptionContent option={option} />}
            renderSelectedContent={(option) => <CategoryOptionContent option={{ ...option, level: 0 }} />}
        />
    );
}
