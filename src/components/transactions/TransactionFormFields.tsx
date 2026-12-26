import { useMemo } from "react";
import { ArrowRight, Layers3, ReceiptText } from "lucide-react";
import { useFinanceTransactions, type Beneficiary, type Category, type Tag, type Transaction, type TransactionSeriesScope, type Wallet } from "../../context/FinanceContext";
import { CategoryPathLabel } from "../common/CategoryPathLabel";
import { DateField } from "./DateField";
import { DescriptionAutocomplete } from "./DescriptionAutocomplete";
import { InstallmentAmountHint } from "./InstallmentAmountHint";
import { MultiSelectCombobox } from "./MultiSelectCombobox";
import { SingleSelectCombobox, type ComboboxOptionBase } from "./SingleSelectCombobox";
import { TransactionDetailsRows } from "./TransactionDetailsRows";
import { BeneficiaryOptionContent, CategoryOptionContent, TagOptionContent, WalletOptionContent } from "./TransactionFormParts";
import { TransactionModeField } from "./TransactionModeField";
import { SHEET_CHIP_CLASS, SHEET_TRIGGER_CLASS, SheetAmount, SheetGroup, SheetRow, SheetToggleChip, type SheetToggleOption } from "./TransactionSheet";

const STATUS_CHIP_OPTIONS: [SheetToggleOption<"paid" | "pending">, SheetToggleOption<"paid" | "pending">] = [
    { value: "paid", label: "Pago", dotClassName: "bg-emerald-400" },
    { value: "pending", label: "Pendente", dotClassName: "bg-amber-300" },
];
import type { TransactionDetailsController } from "./useTransactionDetails";
import type { TransactionFormState } from "./useTransactionForm";

interface WalletOption extends ComboboxOptionBase { wallet: Wallet }
interface CategoryOption extends ComboboxOptionBase { category: Category; level: 0 | 1; rootCategoryId: string; categoryId: string }
interface BeneficiaryOption extends ComboboxOptionBase { beneficiary: Beneficiary }
interface TagOption extends ComboboxOptionBase { tag: Tag }
interface EditScopeOption extends ComboboxOptionBase { scope: TransactionSeriesScope; icon: typeof ReceiptText }

const EDIT_SCOPE_OPTIONS: EditScopeOption[] = [
    { id: "single", label: "Apenas esta transação", searchText: "apenas esta ocorrencia single", scope: "single", icon: ReceiptText },
    { id: "this_and_next", label: "Esta e as próximas", searchText: "esta e as proximas this and next", scope: "this_and_next", icon: ArrowRight },
    { id: "all", label: "Toda a série", searchText: "toda a serie all", scope: "all", icon: Layers3 },
];

function EditScopeOptionContent({ option }: { option: EditScopeOption }) {
    const Icon = option.icon;
    return <div className="flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.12] bg-white/[0.04] text-white/80"><Icon size={14} /></span><span className="truncate">{option.label}</span></div>;
}

interface TransactionFormFieldsProps {
        form: TransactionFormState;
    transaction?: Transaction | null;
    details: TransactionDetailsController;
    disabled: boolean;
    detailsDisabled?: boolean;
}

export function TransactionFormFields({ form, transaction, details, disabled, detailsDisabled = disabled }: TransactionFormFieldsProps) {
    const transactions = useFinanceTransactions();
    const walletOptions = useMemo<WalletOption[]>(() => form.wallets.map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet })), [form.wallets]);
    const categoryOptions = useMemo<CategoryOption[]>(() => {
        const subCategoriesByRoot = new Map<string, Category[]>();
        form.availableCategories.forEach((category) => {
            if (category.parentId) subCategoriesByRoot.set(category.parentId, [...(subCategoriesByRoot.get(category.parentId) ?? []), category]);
        });
        return form.rootCategories.flatMap((rootCategory) => [
            { id: `root:${rootCategory.id}`, label: rootCategory.name, searchText: rootCategory.name, category: rootCategory, level: 0 as const, rootCategoryId: rootCategory.id, categoryId: rootCategory.id },
            ...(subCategoriesByRoot.get(rootCategory.id) ?? []).map((subCategory) => ({ id: `sub:${subCategory.id}`, label: subCategory.name, searchText: `${subCategory.name} ${rootCategory.name}`, category: subCategory, level: 1 as const, rootCategoryId: rootCategory.id, categoryId: subCategory.id })),
        ]);
    }, [form.availableCategories, form.rootCategories]);
    const beneficiaryOptions = useMemo<BeneficiaryOption[]>(() => form.beneficiaries.filter((beneficiary) => beneficiary.isActive || beneficiary.id === form.beneficiaryId).map((beneficiary) => ({ id: beneficiary.id, label: beneficiary.name, searchText: beneficiary.name, beneficiary })), [form.beneficiaries, form.beneficiaryId]);
    const tagOptions = useMemo<TagOption[]>(() => form.tags.map((tag) => ({ id: tag.id, label: tag.name, searchText: tag.name, tag })), [form.tags]);
    const descriptionSuggestionCategoryIds = useMemo(() => categoryOptions.map((option) => option.categoryId), [categoryOptions]);
    const selectedCategoryOptionId = form.subCategoryId ? `sub:${form.subCategoryId}` : form.rootCategoryId ? `root:${form.rootCategoryId}` : "";

    const handleCategorySelect = (optionId: string) => {
        const option = categoryOptions.find((item) => item.id === optionId);
        if (!option) return;
        form.setRootCategoryId(option.rootCategoryId);
        form.setSubCategoryId(option.level === 1 ? option.categoryId : "");
    };

    const handleDescriptionSuggestionSelect = (suggestion: Transaction) => {
        const categoryOption = categoryOptions.find((option) => option.categoryId === suggestion.category.id);
        if (!categoryOption) return;
        form.setRootCategoryId(categoryOption.rootCategoryId);
        form.setSubCategoryId(categoryOption.level === 1 ? categoryOption.categoryId : "");
    };

    const walletField = form.isInvoicePaymentEdit ? (
        <span className="text-sm text-white/75">{transaction?.isNonCashSettlement ? "Sem carteira" : walletOptions.find((option) => option.id === form.walletId)?.label ?? "Carteira removida"}</span>
    ) : (
        <SingleSelectCombobox hideLabel label="Carteira" triggerClassName={SHEET_TRIGGER_CLASS} value={form.walletId} placeholder="Selecione uma carteira" emptyMessage="Nenhuma carteira encontrada." options={walletOptions} onChange={form.setWalletId} renderOptionContent={(option) => <WalletOptionContent option={option} />} disabled={disabled} />
    );

    return (
        <div className="flex flex-col gap-4">
            <section>
                <SheetAmount value={form.amountInput} onChange={form.setAmountInput} disabled={form.isInvoicePaymentEdit || disabled} />
                {transaction && form.isInstallmentEdit && !form.series && form.transactionMode === "installment" && <InstallmentAmountHint transactionId={transaction.id} amountInput={form.amountInput} scope={form.editScope} />}
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    {form.isSeriesEdit ? null : <SheetToggleChip label="Status" options={STATUS_CHIP_OPTIONS} value={form.status === "pending" ? "pending" : "paid"} onChange={form.setStatus} disabled={form.isInvoicePaymentEdit || disabled} />}
                    <DateField hideLabel chip triggerClassName={SHEET_CHIP_CLASS} value={form.date} onChange={form.setDate} onOffset={form.setDateOffset} disabled={disabled} />
                    <TransactionModeField chipClassName={SHEET_CHIP_CLASS} recurrenceCountInput={form.recurrenceCountInput} onRecurrenceCountChange={form.setRecurrenceCountInput} mode={form.transactionMode} installmentCountInput={form.installmentCountInput} onModeChange={form.setTransactionMode} onInstallmentCountChange={form.setInstallmentCountInput} hideInstallmentCount={form.isInstallmentEdit} disabled={form.isInvoicePaymentEdit || form.isTransfer || form.isInstallmentEdit || disabled} />
                </div>
            </section>

            <SheetGroup title="O quê">
                <SheetRow label="Descrição">
                    {form.isInvoicePaymentEdit ? (
                        <input aria-label="Descrição" className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/35" placeholder="Descrição da transação" value={form.description} onChange={(event) => form.setDescription(event.target.value)} disabled={disabled} maxLength={160} />
                    ) : (
                        <DescriptionAutocomplete bare value={form.description} onChange={form.setDescription} onSuggestionSelect={handleDescriptionSuggestionSelect} transactions={transactions} type={form.resolvedType} allowedCategoryIds={descriptionSuggestionCategoryIds} excludeTransactionId={transaction?.id} disabled={disabled} />
                    )}
                </SheetRow>
                <SheetRow label="Categoria">
                    {form.isInvoicePaymentEdit ? <span className="text-sm text-white/75">{transaction ? <CategoryPathLabel category={transaction.category} /> : "Sem categoria"}</span> : <SingleSelectCombobox hideLabel label="Categoria" triggerClassName={SHEET_TRIGGER_CLASS} value={selectedCategoryOptionId} placeholder="Selecione uma categoria" emptyMessage="Nenhuma categoria disponível." options={categoryOptions} onChange={handleCategorySelect} renderOptionContent={(option) => <CategoryOptionContent option={option} />} disabled={disabled} />}
                </SheetRow>
                <SheetRow label="Beneficiário">
                    <SingleSelectCombobox hideLabel label="Beneficiário" triggerClassName={SHEET_TRIGGER_CLASS} value={form.beneficiaryId} placeholder="Selecione um beneficiário" emptyMessage="Nenhum beneficiário encontrado." options={beneficiaryOptions} onChange={form.setBeneficiaryId} renderOptionContent={(option) => <BeneficiaryOptionContent option={option} />} disabled={disabled} />
                </SheetRow>
            </SheetGroup>

            <SheetGroup title={form.resolvedType === "income" ? "Para onde vai" : "De onde sai"}>
                <SheetRow label="Carteira">{walletField}</SheetRow>
                {form.isEditing && form.isSeriesTransaction && !form.isInstallmentEdit && !form.isInvoicePaymentEdit ? (
                    <SheetRow label="Aplicar em">
                        <SingleSelectCombobox disableSearch hideLabel label="Aplicar edição em" triggerClassName={SHEET_TRIGGER_CLASS} value={form.editScope} placeholder="Selecione um escopo" emptyMessage="Nenhum escopo encontrado." options={EDIT_SCOPE_OPTIONS} onChange={(value) => form.setEditScope(value === "all" || value === "this_and_next" ? value : "single")} renderOptionContent={(option) => <EditScopeOptionContent option={option} />} renderSelectedContent={(option) => <span className="truncate">{option.label}</span>} disabled={disabled} />
                    </SheetRow>
                ) : null}
            </SheetGroup>


            <SheetGroup title="Mais">
                <SheetRow label="Tags">
                    <MultiSelectCombobox hideLabel triggerClassName={SHEET_TRIGGER_CLASS} label="Tags" values={form.selectedTagIds} placeholder="Nenhuma tag" emptyMessage="Nenhuma tag cadastrada." options={tagOptions} onChange={form.setSelectedTagIds} renderOptionContent={(option) => <TagOptionContent option={option} />} />
                </SheetRow>
                {form.isSeriesEdit ? null : <TransactionDetailsRows details={details} disabled={detailsDisabled} />}
            </SheetGroup>
        </div>
    );
}
