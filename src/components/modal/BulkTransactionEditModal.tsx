import { useMemo, useState } from "react";
import type { Transaction, TransactionStatus } from "../../context/FinanceContext";
import {
    useFinanceActions,
    useFinanceBeneficiaries,
    useFinanceCategories,
    useFinanceCreditCardInvoices,
    useFinanceCreditCards,
    useFinanceTags,
    useFinanceTransactionGroups,
    useFinanceTransactions,
    useFinanceWallets,
} from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { MultiSelectCombobox } from "../transactions/MultiSelectCombobox";
import { SingleSelectCombobox } from "../transactions/SingleSelectCombobox";
import { BeneficiaryOptionContent, CategoryOptionContent, TagOptionContent } from "../transactions/TransactionFormParts";
import { SHEET_TRIGGER_CLASS, SheetGroup } from "../transactions/TransactionSheet";
import { SummaryPanel } from "../transactions/TransactionSummaryPanel";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { ModalFooterAction, ModalPanel } from "./ModalChrome";
import { ModalStructure } from "./ModalStructure";
import { BulkDeleteConfirm } from "./bulkEdit/BulkDeleteConfirm";
import { BulkEditPreview } from "./bulkEdit/BulkEditPreview";
import { BulkFieldRow } from "./bulkEdit/BulkFieldRow";
import { buildBeneficiaryOptions, buildCategoryOptions, buildTagOptions, getStatusOptions } from "./bulkEdit/bulkEditOptions";
import { describeDateRange, describeTotals, findPartialSeries, formatCycleLabel, pluralTransactions, type BulkPatch } from "./bulkEdit/bulkEditSummary";

interface BulkTransactionEditModalProps {
    transactions: Transaction[];
    context: "wallet" | "invoice";
    onApplied?: () => void;
}

const TRIGGER_CLASS = `${SHEET_TRIGGER_CLASS} pr-6! [&>svg]:hidden`;
/** Campo ligado e ainda sem valor: o convite fica em âmbar. */
const triggerClass = (empty: boolean) => (empty ? `${TRIGGER_CLASS} [&_span]:text-amber-200` : TRIGGER_CLASS);

export function BulkTransactionEditModal({ transactions, context, onApplied }: BulkTransactionEditModalProps) {
    const { updateTransactionsBulk } = useFinanceActions();
    const categories = useFinanceCategories();
    const beneficiaries = useFinanceBeneficiaries();
    const tags = useFinanceTags();
    const allTransactions = useFinanceTransactions();
    const groups = useFinanceTransactionGroups();
    const wallets = useFinanceWallets();
    const cards = useFinanceCreditCards();
    const invoices = useFinanceCreditCardInvoices();
    const { closeModal } = useModal();

    const [categoryEnabled, setCategoryEnabled] = useState(false);
    const [beneficiaryEnabled, setBeneficiaryEnabled] = useState(false);
    const [statusEnabled, setStatusEnabled] = useState(false);
    const [tagsEnabled, setTagsEnabled] = useState(false);
    const [categoryId, setCategoryId] = useState("");
    const [beneficiaryId, setBeneficiaryId] = useState("");
    const [status, setStatus] = useState<TransactionStatus>("pending");
    const [tagIdsToAdd, setTagIdsToAdd] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const types = new Set(transactions.map((transaction) => transaction.type));
    const categoryType = types.size !== 1 ? null : types.has("income") ? "income" : types.has("spending") ? "expense" : null;
    const canPatchCategory = categoryType !== null;
    const canPatchBeneficiary = !types.has("transfer");

    const statusOptions = useMemo(() => getStatusOptions(context), [context]);
    const categoryOptions = useMemo(() => (categoryType ? buildCategoryOptions(categories, categoryType) : []), [categories, categoryType]);
    const beneficiaryOptions = useMemo(() => buildBeneficiaryOptions(beneficiaries), [beneficiaries]);
    const tagOptions = useMemo(() => buildTagOptions(tags), [tags]);
    const partialSeries = useMemo(() => findPartialSeries(transactions, allTransactions, groups), [allTransactions, groups, transactions]);

    const patch: BulkPatch = {
        categoryId: categoryEnabled && canPatchCategory && categoryId ? categoryId : undefined,
        beneficiaryId: beneficiaryEnabled && canPatchBeneficiary && beneficiaryId ? beneficiaryId : undefined,
        status: statusEnabled ? status : undefined,
        tagIdsToAdd: tagsEnabled && tagIdsToAdd.length > 0 ? tagIdsToAdd : undefined,
    };
    const canSubmit = Object.values(patch).some((value) => value !== undefined);

    const labelOf = (options: { id: string; label: string }[], id: string) => options.find((option) => option.id === id)?.label;
    const names = { category: labelOf(categoryOptions, categoryId), beneficiary: labelOf(beneficiaryOptions, beneficiaryId), tags: new Map(tags.map((tag) => [tag.id, tag.name])) };

    const seriesSubject = partialSeries.length > 1 ? "parcelas ou recorrências" : partialSeries[0]?.installmentNumber ? "uma parcela" : "uma recorrência";
    const seriesWarning = partialSeries.length > 0 ? `Há ${seriesSubject} na seleção. Só as linhas selecionadas mudam, o resto da série fica como está.` : null;

    /** Valor comum a todas as selecionadas, ou `null`. */
    function shared<T>(pick: (transaction: Transaction) => T): T | null {
        return new Set(transactions.map(pick)).size === 1 ? pick(transactions[0]) : null;
    }
    const invoiceId = shared((item) => item.invoiceId);
    const cardId = shared((item) => item.creditCardId);
    const walletId = shared((item) => item.inWallet);
    const cycleKey = context === "invoice" ? invoices.find((invoice) => invoice.id === invoiceId)?.cycleKey : undefined;
    const sourceName = context === "invoice" ? cards.find((card) => card.id === cardId)?.name : wallets.find((wallet) => wallet.id === walletId)?.name;
    const chips = [...describeTotals(transactions), cycleKey ? `Fatura ${formatCycleLabel(cycleKey)}` : describeDateRange(transactions), sourceName].filter(Boolean);

    const apply = async (changes: BulkPatch) => {
        if (submitting) {
            return;
        }

        setSubmitting(true);
        setError("");
        try {
            await updateTransactionsBulk({ transactionIds: transactions.map((transaction) => transaction.id), ...changes });
            onApplied?.();
            closeModal();
        } catch (failure) {
            console.error("Failed to update transactions in bulk:", failure);
            setError(failure instanceof Error ? failure.message : "Não deu para aplicar. Tente de novo.");
            setSubmitting(false);
        }
    };

    if (confirmingDelete) {
        return <BulkDeleteConfirm transactions={transactions} groups={groups} partialSeries={partialSeries} onCancel={() => setConfirmingDelete(false)} onDeleted={onApplied} />;
    }

    const categoryPath = (option: (typeof categoryOptions)[number]) => {
        const parent = categories.find((category) => category.id === option.category.parentId)?.name;
        return <span className="block truncate">{parent ? `${parent} › ${option.label}` : option.label}</span>;
    };

    return (
        <ModalStructure height="auto" width="920px">
            <ModalPanel className="max-h-full p-0! sm:flex-row">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <header className="shrink-0 px-5 pt-5">
                        <h2 className="text-xs uppercase tracking-[0.08em] text-white/40">Edição em massa</h2>
                    </header>
                    <div className={`elegant-scrollbar mt-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-5 transition-opacity ${submitting ? "opacity-60" : ""}`}>
                        <div className="shrink-0">
                            <p className="font-mono text-[32px] leading-tight">{pluralTransactions(transactions.length)}</p>
                            <ul className="mt-3 flex flex-wrap gap-2">
                                {chips.map((chip) => (
                                    <li key={chip} className="rounded-full border border-white/[0.08] px-2.5 py-0.5 text-xs text-white/55">{chip}</li>
                                ))}
                            </ul>
                        </div>
                        <SheetGroup title="O que mudar">
                            <BulkFieldRow label="Categoria" checked={categoryEnabled} onCheckedChange={setCategoryEnabled} disabled={submitting} unavailable={canPatchCategory ? undefined : "Só quando tudo é receita ou tudo é despesa"}>
                                <SingleSelectCombobox hideLabel hideIndicator label="Categoria" triggerClassName={triggerClass(!categoryId)} value={categoryId} placeholder="Escolha a categoria" emptyMessage="Nenhuma categoria encontrada." options={categoryOptions} onChange={setCategoryId} renderOptionContent={(option) => <CategoryOptionContent option={option} />} renderSelectedContent={categoryPath} disabled={submitting} />
                            </BulkFieldRow>
                            <BulkFieldRow label="Beneficiário" checked={beneficiaryEnabled} onCheckedChange={setBeneficiaryEnabled} disabled={submitting} unavailable={canPatchBeneficiary ? undefined : "Transferências não têm beneficiário"}>
                                <SingleSelectCombobox hideLabel hideIndicator label="Beneficiário" triggerClassName={triggerClass(!beneficiaryId)} value={beneficiaryId} placeholder="Escolha o beneficiário" emptyMessage="Nenhum beneficiário encontrado." options={beneficiaryOptions} onChange={setBeneficiaryId} renderOptionContent={(option) => <BeneficiaryOptionContent option={option} />} disabled={submitting} />
                            </BulkFieldRow>
                            <BulkFieldRow label="Status" checked={statusEnabled} onCheckedChange={setStatusEnabled} disabled={submitting}>
                                <SingleSelectCombobox
                                    hideLabel
                                    hideIndicator
                                    disableSearch
                                    label="Status"
                                    triggerClassName={TRIGGER_CLASS}
                                    value={status}
                                    placeholder="Escolha o status"
                                    emptyMessage="Nenhum status encontrado."
                                    options={statusOptions}
                                    onChange={(value) => setStatus(value as TransactionStatus)}
                                    renderOptionContent={(option) => <span className="truncate">{option.label}</span>}
                                    renderSelectedContent={(option) => (
                                        <span className="flex justify-between gap-3">
                                            <span className="truncate">{option.label}</span>
                                            {context === "invoice" ? <span className="truncate text-xs text-white/40">Pendente ou Ignorada</span> : null}
                                        </span>
                                    )}
                                    disabled={submitting}
                                />
                            </BulkFieldRow>
                            <BulkFieldRow label="Tags" offText="Manter como estão" checked={tagsEnabled} onCheckedChange={setTagsEnabled} disabled={submitting}>
                                <MultiSelectCombobox
                                    hideLabel
                                    label="Tags"
                                    triggerClassName={triggerClass(tagIdsToAdd.length === 0)}
                                    values={tagIdsToAdd}
                                    placeholder="Escolha as tags"
                                    emptyMessage="Nenhuma tag encontrada."
                                    options={tagOptions}
                                    onChange={setTagIdsToAdd}
                                    renderOptionContent={(option) => <TagOptionContent option={option} />}
                                    renderSelectedSummary={(selected) => (
                                        <span className="flex flex-wrap gap-1.5">
                                            {selected.map((option) => (
                                                <span key={option.id} className="rounded-full border border-accent/40 px-2.5 py-0.5 text-xs text-white">{option.label}</span>
                                            ))}
                                        </span>
                                    )}
                                    disabled={submitting}
                                />
                            </BulkFieldRow>
                        </SheetGroup>
                    </div>
                    <div className="flex shrink-0 gap-1 border-t border-white/[0.08] px-5 py-3">
                        <ModalFooterAction onClick={() => void apply({ status: "skipped" })} disabled={submitting}>Ignorar</ModalFooterAction>
                        <ModalFooterAction tone="danger" onClick={() => setConfirmingDelete(true)} disabled={submitting}>Excluir</ModalFooterAction>
                    </div>
                </div>
                <SummaryPanel
                    onClose={closeModal}
                    closeDisabled={submitting}
                    actions={
                        <>
                            <Button variant="primary" onClick={() => void apply(patch)} disabled={!canSubmit || submitting} className="h-10 w-full">
                                {submitting ? <span className="animate-pulse motion-reduce:animate-none">Aplicando...</span> : `Aplicar em ${pluralTransactions(transactions.length)}`}
                            </Button>
                            <Button variant="ghost" onClick={closeModal} disabled={submitting} className="h-10 w-full">
                                Cancelar
                            </Button>
                        </>
                    }
                >
                    {error ? <Alert tone="error" className="shrink-0">{error}</Alert> : null}
                    <BulkEditPreview transactions={transactions} groups={groups} patch={patch} names={names} seriesWarning={seriesWarning} />
                </SummaryPanel>
            </ModalPanel>
        </ModalStructure>
    );
}
