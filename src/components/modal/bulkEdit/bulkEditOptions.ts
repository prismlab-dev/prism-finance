import type { Beneficiary, Category, Tag, TransactionStatus } from "../../../context/FinanceContext";
import type { ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";

export interface CategoryOption extends ComboboxOptionBase {
    category: Category;
    level: 0 | 1;
    categoryId: string;
}

export interface BeneficiaryOption extends ComboboxOptionBase {
    beneficiary: Beneficiary;
}

export interface TagOption extends ComboboxOptionBase {
    tag: Tag;
}

export interface StatusOption extends ComboboxOptionBase {
    status: TransactionStatus;
}

export function getStatusOptions(context: "wallet" | "invoice"): StatusOption[] {
    const pending: StatusOption = { id: "pending", label: "Pendente", searchText: "pendente aberta", status: "pending" };
    const skipped: StatusOption = { id: "skipped", label: "Ignorada", searchText: "ignorada skipped", status: "skipped" };
    if (context === "invoice") return [pending, skipped];
    return [pending, { id: "paid", label: "Paga", searchText: "paga concluida recebida", status: "paid" }, skipped];
}

export function buildCategoryOptions(categories: Category[], categoryType: Category["type"]): CategoryOption[] {
    const available = categories.filter((category) => category.type === categoryType && category.isActive);
    const toOption = (category: Category, level: 0 | 1, rootName = ""): CategoryOption => ({
        id: category.id,
        label: category.name,
        searchText: `${category.name} ${rootName}`.trim(),
        category,
        level,
        categoryId: category.id,
    });

    return available
        .filter((category) => !category.parentId)
        .flatMap((root) => [toOption(root, 0), ...available.filter((category) => category.parentId === root.id).map((category) => toOption(category, 1, root.name))]);
}

export function buildBeneficiaryOptions(beneficiaries: Beneficiary[]): BeneficiaryOption[] {
    return beneficiaries.filter((beneficiary) => beneficiary.isActive).map((beneficiary) => ({ id: beneficiary.id, label: beneficiary.name, searchText: beneficiary.name, beneficiary }));
}

export function buildTagOptions(tags: Tag[]): TagOption[] {
    return tags.filter((tag) => tag.isActive).map((tag) => ({ id: tag.id, label: tag.name, searchText: tag.name, tag }));
}
