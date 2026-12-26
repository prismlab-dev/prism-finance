import { buildCardInvoiceOptions, shiftCycleKey } from "./cardInvoiceOptions";
import { InvoiceOptionContent } from "./InvoiceOptionContent";
import { occurrenceId } from "../../context/finance/recurrence/projectOccurrences";
import { TransactionModeField } from "./TransactionModeField";
import { defaultInvoiceOption, filterInvoiceOption } from "./invoiceSelection";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, SquareSlash, Trash2 } from "lucide-react";
import type { Category, Transaction, TransactionMode, TransactionSeriesScope, TransactionStatus } from "../../context/FinanceContext";
import {
    SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID,
    useFinanceActions,
    useFinanceBeneficiaries,
    useFinanceCategories,
    useFinanceCreditCardInvoices,
    useFinanceCreditCards,
    useFinanceFavoriteCreditCard,
    useFinanceSession,
    useFinanceTags,
    useFinanceTransactions,
    useFinanceTransactionGroups,
} from "../../context/FinanceContext";
import { buildCreditCardInvoiceId, getCreditCardInvoiceMonthKey, parseCreditCardInvoiceId, resolveCreditCardInvoiceCycle, resolveCreditCardInvoiceCycleFromCycleKey } from "../../context/financeTypes";
import { createId, findCurrentUserSelfBeneficiary } from "../../context/finance/helpers";
import { useModal } from "../../context/ModalContext";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber, formatAmountInputFromValue } from "../../lib/currencyMask";
import { addMonthsToLocalDate, getLocalTodayDate } from "../../lib/localDate";
import { useInstallmentSeriesEdit } from "./useInstallmentSeriesEdit";
import { DateField } from "./DateField";
import { DescriptionAutocomplete } from "./DescriptionAutocomplete";
import { MultiSelectCombobox } from "./MultiSelectCombobox";
import { SingleSelectCombobox } from "./SingleSelectCombobox";
import { TransactionDetailsRows } from "./TransactionDetailsRows";
import { SHEET_CHIP_CLASS, SHEET_TRIGGER_CLASS, SheetAmount, SheetGroup, SheetRow, SheetToggleChip, TransactionTypeSwitch, handleSheetKeyDown, sheetSaveHint, type TransactionSheetKind } from "./TransactionSheet";
import { useSaveAndContinue } from "./SaveAndContinue";
import { CardLimitImpact, SummaryPanel, SummarySaveButtons } from "./TransactionSummaryPanel";
import { getTransactionSubmitErrorMessage } from "./transactionSubmitError";
import { ModalFooterAction } from "../modal/ModalChrome";
import { useTransactionDetails } from "./useTransactionDetails";
import {
    BeneficiaryOptionContent,
    CategoryOptionContent,
    CreditCardOptionContent,
    EDIT_SCOPE_OPTIONS,
    EditScopeOptionContent,
    EditScopeSelectedContent,
    TagOptionContent,
    type BeneficiaryOption,
    type CategoryOption,
    type CreditCardOption,
    type TagOption,
} from "./CardSpendingOptions";
import { DELETE_ALL_INSTALLMENTS_ACTION } from "./transactionContextActions";
import { useTransactionContextActionHandler } from "./useTransactionContextActionHandler";
import { InstallmentAmountHint } from "./InstallmentAmountHint";
import { customInstallmentAmounts, NO_INSTALLMENT_OVERRIDES, type InstallmentOverrides } from "./installmentPreview";
import { useInstallmentPlan } from "./useInstallmentPlan";
import { InstallmentPreviewPanel } from "./InstallmentPreviewPanel";

interface CardSpendingFormProps {
    transaction?: Transaction | null;
    prefill?: CardSpendingFormPrefill;
    /** Troca o tipo no seletor do topo (só na criação). */
    onTypeChange?: (kind: TransactionSheetKind) => void;
    /** Edita todas as parcelas; sem isso, uma parcela aberta edita só ela. */
    seriesEdit?: boolean;
}

export interface CardSpendingFormPrefill {
    initialCreditCardId?: string;
    initialInvoiceId?: string;
    initialCycleKey?: string;
    initialDate?: string;
    initialValues?: Pick<Transaction, "value" | "description" | "category" | "beneficiaryId" | "tagIds">;
}

const DATE_SHORTCUTS = [
    { label: "Hoje", offsetInDays: 0 },
    { label: "Ontem", offsetInDays: -1 },
];

function normalizeIgnoredInstallmentsCountInput(value: string, installmentCount: number | null): number {
    if (!installmentCount || installmentCount < 2) {
        return 0;
    }

    const parsedValue = Number(value);
    const safeValue = Number.isFinite(parsedValue) ? Math.floor(parsedValue) : 0;
    return Math.max(0, Math.min(installmentCount - 1, safeValue));
}

export function CardSpendingForm(props: CardSpendingFormProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return <CardSpendingFormBody key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />;
}

function CardSpendingFormBody({
    transaction = null,
    prefill,
    onTypeChange,
    seriesEdit = false,
    justSaved,
    onSavedAndContinue,
}: CardSpendingFormProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const { closeModal } = useModal();
    const handleContextAction = useTransactionContextActionHandler();
    const { addTransaction, deleteTransactionWithScope, updateTransaction } = useFinanceActions();
    const creditCards = useFinanceCreditCards();
    const favoriteCreditCardId = useFinanceFavoriteCreditCard();
    const creditCardInvoices = useFinanceCreditCardInvoices();
    const transactionGroups = useFinanceTransactionGroups();
    const transactions = useFinanceTransactions();
    const categories = useFinanceCategories();
    const { user } = useFinanceSession();
    const beneficiaries = useFinanceBeneficiaries();
    const allTags = useFinanceTags();
    const isEditing = Boolean(transaction);
    const sourceGroup = useMemo(() => (transaction ? (transactionGroups.find((item) => item.id === transaction.groupId) ?? null) : null), [transaction, transactionGroups]);
    const isSeriesTransaction = Boolean(sourceGroup && sourceGroup.transactionMode !== "single");
    const isInstallmentEdit = sourceGroup?.transactionMode === "installment";
    const initialPrefillInvoiceId = !isEditing ? (prefill?.initialInvoiceId?.trim() ?? "") : "";
    const parsedInitialPrefillInvoice = !isEditing && initialPrefillInvoiceId ? parseCreditCardInvoiceId(initialPrefillInvoiceId) : null;
    const initialPrefillCreditCardId = !isEditing ? prefill?.initialCreditCardId?.trim() || parsedInitialPrefillInvoice?.creditCardId || "" : "";
    const initialPrefillDate = !isEditing ? (prefill?.initialDate?.trim() ?? "") : "";
    const leadingSkippedInstallmentsCount = useMemo(() => {
        if (!sourceGroup || sourceGroup.transactionMode !== "installment") {
            return 0;
        }

        const groupedTransactions = transactions
            .filter((item) => item.groupId === sourceGroup.id)
            .sort((a, b) => {
                const aInstallmentNumber = a.installmentNumber ?? Number.MAX_SAFE_INTEGER;
                const bInstallmentNumber = b.installmentNumber ?? Number.MAX_SAFE_INTEGER;
                if (aInstallmentNumber !== bInstallmentNumber) {
                    return aInstallmentNumber - bInstallmentNumber;
                }
                if (a.date === b.date) {
                    return a.meta.criado_em.localeCompare(b.meta.criado_em);
                }
                return a.date.localeCompare(b.date);
            });

        let skippedCount = 0;
        for (const groupedTransaction of groupedTransactions) {
            if (groupedTransaction.status !== "skipped") {
                break;
            }
            skippedCount += 1;
        }

        return skippedCount;
    }, [sourceGroup, transactions]);

    const series = useInstallmentSeriesEdit(transaction, seriesEdit && isInstallmentEdit);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [draftTransactionId] = useState(() => createId("tx"));
    const [transactionSaved, setTransactionSaved] = useState(false);
    const financialFieldsDisabled = submitting || transactionSaved;
    const [amountInput, setAmountInputState] = useState(() => formatAmountInputFromValue(series?.total ?? transaction?.value ?? prefill?.initialValues?.value ?? 0));
    const [description, setDescription] = useState(transaction?.description ?? prefill?.initialValues?.description ?? "");
    const [date, setDate] = useState(transaction?.date ?? (initialPrefillDate || getLocalTodayDate()));
    const [creditCardId, setCreditCardId] = useState(transaction?.creditCardId ?? (initialPrefillCreditCardId || favoriteCreditCardId || ""));
    const [invoiceId, setInvoiceId] = useState(transaction?.invoiceId ?? initialPrefillInvoiceId);
    const [commitment, setCommitment] = useState<"forecast" | "posted">(transaction?.commitment ?? "posted");
    const [categoryId, setCategoryId] = useState(transaction?.category.id ?? prefill?.initialValues?.category.id ?? "");
    const [beneficiaryId, setBeneficiaryId] = useState(transaction?.beneficiaryId ?? prefill?.initialValues?.beneficiaryId ?? "");
    const [selectedTagIds, setSelectedTagIds] = useState<string[]>(transaction?.tagIds ?? prefill?.initialValues?.tagIds ?? []);
    const [recurrenceCountInput, setRecurrenceCountInput] = useState(() => sourceGroup?.recurrenceRule?.end.type === "count" ? String(sourceGroup.recurrenceRule.end.count) : "");
    const [spendingMode, setSpendingMode] = useState<TransactionMode>(() => sourceGroup?.transactionMode ?? "single");
    const [installmentCountInput, setInstallmentCountInput] = useState(() =>
        sourceGroup?.transactionMode === "installment" && sourceGroup.installmentCount ? String(sourceGroup.installmentCount) : "2",
    );
    const [ignoredInstallmentsCountInput, setIgnoredInstallmentsCountInput] = useState(() => (sourceGroup?.transactionMode === "installment" ? String(leadingSkippedInstallmentsCount) : "0"));
    const [installmentOverrides, setInstallmentOverrides] = useState<InstallmentOverrides>(series?.initialOverrides ?? NO_INSTALLMENT_OVERRIDES);
    const [editScope, setEditScope] = useState<TransactionSeriesScope>(seriesEdit ? "all" : "single");
    const isFutureRecurringOccurrence = spendingMode === "recurring" && date > getLocalTodayDate();
    const details = useTransactionDetails({ transactionId: transaction?.id ?? (spendingMode === "recurring" ? occurrenceId(`group-${draftTransactionId}`, 1) : draftTransactionId), userId: user?.uid, loadExisting: isEditing });
    const activeCreditCards = useMemo(() => creditCards.filter((card) => card.isActive), [creditCards]);
    const selectableCreditCards = useMemo(() => creditCards.filter((card) => card.isActive || (isEditing && card.id === creditCardId)), [creditCardId, creditCards, isEditing]);

    const amountValue = useMemo(() => parseCurrencyDigitsToNumber(extractCurrencyDigits(amountInput)), [amountInput]);

    useEffect(() => {
        if (!transaction) {
            return;
        }

        setAmountInputState(formatAmountInputFromValue(series?.total ?? transaction.value));
        setDescription(transaction.description ?? "");
        setDate(transaction.date ?? getLocalTodayDate());
        setCreditCardId(transaction.creditCardId ?? favoriteCreditCardId ?? "");
        setInvoiceId(transaction.invoiceId ?? "");
        setCommitment(transaction.commitment ?? "posted");
        previousDateRef.current = transaction.date ?? getLocalTodayDate();
        setCategoryId(transaction.category.id ?? "");
        setBeneficiaryId(transaction.beneficiaryId ?? "");
        setSelectedTagIds(transaction.tagIds ?? []);
        setSpendingMode(sourceGroup?.transactionMode ?? "single");
        setInstallmentCountInput(sourceGroup?.transactionMode === "installment" && sourceGroup.installmentCount ? String(sourceGroup.installmentCount) : "2");
        setIgnoredInstallmentsCountInput(sourceGroup?.transactionMode === "installment" ? String(leadingSkippedInstallmentsCount) : "0");
        setEditScope(seriesEdit ? "all" : "single");
    }, [favoriteCreditCardId, leadingSkippedInstallmentsCount, seriesEdit, sourceGroup?.installmentCount, sourceGroup?.transactionMode, transaction?.id]);

    useEffect(() => {
        if (isFutureRecurringOccurrence && (!transaction || transaction.date !== date)) setCommitment("forecast");
    }, [date, isFutureRecurringOccurrence, transaction]);

    useEffect(() => {
        const fallbackCardId =
            activeCreditCards.find((card) => card.id === favoriteCreditCardId)?.id ??
            activeCreditCards[0]?.id ??
            (isEditing ? (creditCards.find((card) => card.id === favoriteCreditCardId)?.id ?? creditCards[0]?.id ?? "") : "");
        if (!selectableCreditCards.some((card) => card.id === creditCardId)) {
            setCreditCardId(fallbackCardId);
            return;
        }

        if (!isEditing && creditCards.some((card) => card.id === creditCardId && !card.isActive)) {
            setCreditCardId(fallbackCardId);
        }
    }, [activeCreditCards, creditCardId, creditCards, favoriteCreditCardId, isEditing, selectableCreditCards]);

    const selectedCategoryIdsToKeep = useMemo(() => {
        const ids = new Set<string>();
        if (!categoryId) {
            return ids;
        }
        const selectedCategory = categories.find((item) => item.id === categoryId);
        if (!selectedCategory) {
            return ids;
        }
        ids.add(selectedCategory.id);
        if (selectedCategory.parentId) {
            ids.add(selectedCategory.parentId);
        }
        return ids;
    }, [categories, categoryId]);

    const categoryOptions = useMemo<CategoryOption[]>(() => {
        const expenseCategories = categories.filter(
            (item) => item.type === "expense" && item.id !== SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID && (item.isActive || selectedCategoryIdsToKeep.has(item.id)),
        );
        const subCategoriesByRoot = new Map<string, Category[]>();

        for (const category of expenseCategories) {
            if (!category.parentId) {
                continue;
            }

            const list = subCategoriesByRoot.get(category.parentId) ?? [];
            list.push(category);
            subCategoriesByRoot.set(category.parentId, list);
        }

        return expenseCategories
            .filter((category) => !category.parentId)
            .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
            .flatMap((rootCategory) => {
                const rootOption: CategoryOption = {
                    id: `root:${rootCategory.id}`,
                    label: rootCategory.name,
                    searchText: rootCategory.name,
                    category: rootCategory,
                    level: 0,
                    rootCategoryId: rootCategory.id,
                    categoryId: rootCategory.id,
                };

                const subCategoryOptions = (subCategoriesByRoot.get(rootCategory.id) ?? [])
                    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
                    .map((subCategory) => ({
                        id: `sub:${subCategory.id}`,
                        label: subCategory.name,
                        searchText: `${subCategory.name} ${rootCategory.name}`,
                        category: subCategory,
                        level: 1 as const,
                        rootCategoryId: rootCategory.id,
                        categoryId: subCategory.id,
                    }));

                return [rootOption, ...subCategoryOptions];
            });
    }, [categories, selectedCategoryIdsToKeep]);

    useEffect(() => {
        if (categoryOptions.some((option) => option.categoryId === categoryId)) {
            return;
        }
        setCategoryId(categoryOptions[0]?.categoryId ?? "");
    }, [categoryId, categoryOptions]);

    const beneficiaryOptions = useMemo<BeneficiaryOption[]>(
        () =>
            beneficiaries
                .filter((beneficiary) => beneficiary.isActive || beneficiary.id === beneficiaryId)
                .map((beneficiary) => ({
                    id: beneficiary.id,
                    label: beneficiary.name,
                    searchText: beneficiary.name,
                    beneficiary,
                })),
        [beneficiaries, beneficiaryId],
    );

    useEffect(() => {
        const defaultBeneficiary = findCurrentUserSelfBeneficiary(beneficiaries, user?.uid) ?? beneficiaries.find((item) => item.isActive) ?? beneficiaries[0];
        if (!defaultBeneficiary) {
            setBeneficiaryId("");
            return;
        }
        if (!beneficiaries.some((item) => item.id === beneficiaryId)) {
            setBeneficiaryId(defaultBeneficiary.id);
        }
    }, [beneficiaries, beneficiaryId, user?.uid]);

    const selectedCard = useMemo(() => selectableCreditCards.find((card) => card.id === creditCardId) ?? null, [creditCardId, selectableCreditCards]);
    const openCycle = useMemo(() => (selectedCard ? resolveCreditCardInvoiceCycle(getLocalTodayDate(), selectedCard.closingDay, selectedCard.dueDay) : null), [selectedCard]);
    const automaticCycle = useMemo(() => {
        if (!selectedCard) {
            return null;
        }

        const purchaseCycle = resolveCreditCardInvoiceCycle(date || getLocalTodayDate(), selectedCard.closingDay, selectedCard.dueDay);
        // The date is the purchase date: each installment falls one cycle after the previous one.
        const cycleKey = shiftCycleKey(purchaseCycle.cycleKey, isInstallmentEdit ? (transaction?.installmentNumber ?? 1) - 1 : 0);
        return resolveCreditCardInvoiceCycleFromCycleKey(cycleKey, selectedCard.closingDay, selectedCard.dueDay);
    }, [date, isInstallmentEdit, selectedCard, transaction?.installmentNumber]);
    const prefillInvoiceId = !isEditing ? (prefill?.initialInvoiceId?.trim() ?? "") : "";
    const prefillParsedInvoice = useMemo(() => (prefillInvoiceId ? parseCreditCardInvoiceId(prefillInvoiceId) : null), [prefillInvoiceId]);
    const prefillCycleKey = useMemo(() => {
        if (isEditing) {
            return "";
        }

        const cycleFromProps = prefill?.initialCycleKey?.trim() ?? "";
        return cycleFromProps || prefillParsedInvoice?.cycleKey || "";
    }, [isEditing, prefill?.initialCycleKey, prefillParsedInvoice?.cycleKey]);
    const transactionCycleKey = useMemo(() => {
        if (!transaction?.invoiceId) {
            return "";
        }
        return parseCreditCardInvoiceId(transaction.invoiceId)?.cycleKey ?? "";
    }, [transaction?.invoiceId]);
    const anchorCycleKey = useMemo(() => {
        if (prefillCycleKey) {
            return prefillCycleKey;
        }
        if (transactionCycleKey) {
            return transactionCycleKey;
        }
        return openCycle?.cycleKey ?? "";
    }, [openCycle?.cycleKey, prefillCycleKey, transactionCycleKey]);
    const preferredPrefillInvoiceId = useMemo(() => {
        if (isEditing || !selectedCard) {
            return "";
        }

        if (prefillInvoiceId && prefillParsedInvoice?.creditCardId === selectedCard.id) {
            return prefillInvoiceId;
        }

        if (prefillCycleKey) {
            return buildCreditCardInvoiceId(selectedCard.id, prefillCycleKey);
        }

        return "";
    }, [isEditing, prefillCycleKey, prefillInvoiceId, prefillParsedInvoice?.creditCardId, selectedCard]);

    const invoiceOptions = useMemo(() => buildCardInvoiceOptions(selectedCard, creditCardInvoices, [
        openCycle?.cycleKey ?? "", automaticCycle?.cycleKey ?? "",
        ...Array.from({ length: 5 }, (_, offset) => anchorCycleKey ? shiftCycleKey(anchorCycleKey, offset) : ""),
    ]), [anchorCycleKey, automaticCycle?.cycleKey, creditCardInvoices, openCycle?.cycleKey, selectedCard]);

    const automaticInvoiceId = useMemo(() => {
        if (!selectedCard || !automaticCycle?.cycleKey) {
            return "";
        }

        const option = invoiceOptions.find((item) => item.cycleKey === automaticCycle.cycleKey);
        return option && (!option.disabled || option.id === transaction?.invoiceId) ? option.id : "";
    }, [automaticCycle?.cycleKey, invoiceOptions, selectedCard, transaction?.invoiceId]);

    const previousDateRef = useRef(date);

    useEffect(() => {
        if (previousDateRef.current === date) {
            return;
        }
        previousDateRef.current = date;
        if (automaticInvoiceId) {
            setInvoiceId(automaticInvoiceId);
        }
    }, [automaticInvoiceId, date]);
    const selectedResolvedInvoiceOption = useMemo(() => invoiceOptions.find((option) => option.id === invoiceId) ?? null, [invoiceOptions, invoiceId]);
    const parsedPlanCount = Number(installmentCountInput);
    const setTotalAmount = useCallback((value: number) => setAmountInputState(formatAmountInputFromValue(value)), []);
    const setPlanOverrides = useMemo(() => (series ? series.wrapSetOverrides(setInstallmentOverrides, amountValue) : setInstallmentOverrides), [amountValue, series]);
    const selectedInvoiceMonth = selectedResolvedInvoiceOption ? `${getCreditCardInvoiceMonthKey(selectedResolvedInvoiceOption.invoice)}-01` : "";
    const installmentPlan = useInstallmentPlan({
        enabled: spendingMode === "installment" && (!isInstallmentEdit || Boolean(series)),
        amount: amountValue,
        countInput: series?.countInput ?? installmentCountInput,
        ignoredCount: series ? series.ignoredCount : normalizeIgnoredInstallmentsCountInput(ignoredInstallmentsCountInput, Number.isInteger(parsedPlanCount) && parsedPlanCount >= 2 ? parsedPlanCount : null),
        lockedIndexes: series?.lockedIndexes,
        // In the series the invoice field is the opened installment's; the preview starts at the first one.
        startDate: series && selectedInvoiceMonth ? addMonthsToLocalDate(selectedInvoiceMonth, -series.selectedIndex) : selectedInvoiceMonth,
        showDay: false,
        disabled: financialFieldsDisabled,
        overrides: installmentOverrides,
        setOverrides: setPlanOverrides,
        setTotalAmount,
    });

    useEffect(() => {
        if (invoiceOptions.length < 1) {
            setInvoiceId("");
            return;
        }
        if (invoiceOptions.some((option) => option.id === invoiceId && (option.invoice.status !== "paid" || option.id === transaction?.invoiceId))) {
            return;
        }
        const preferred = defaultInvoiceOption(invoiceOptions, preferredPrefillInvoiceId);
        const openOption = invoiceOptions.find((option) => option.visualStatus === "open");
        setInvoiceId((preferredPrefillInvoiceId ? preferred : openOption ?? preferred)?.invoice.id ?? "");
    }, [invoiceId, invoiceOptions, preferredPrefillInvoiceId, transaction?.invoiceId]);

    const creditCardOptions = useMemo<CreditCardOption[]>(
        () =>
            selectableCreditCards.map((card) => ({
                id: card.id,
                label: card.name,
                searchText: card.name,
                creditCard: card,
            })),
        [selectableCreditCards],
    );

    const selectedCategoryOptionId = useMemo(() => {
        if (!categoryId) {
            return "";
        }
        const selectedOption = categoryOptions.find((option) => option.categoryId === categoryId);
        return selectedOption?.id ?? "";
    }, [categoryId, categoryOptions]);
    const descriptionSuggestionCategoryIds = useMemo(() => categoryOptions.map((option) => option.categoryId), [categoryOptions]);

    const handleCategorySelect = (optionId: string) => {
        const selectedOption = categoryOptions.find((option) => option.id === optionId);
        if (!selectedOption) {
            return;
        }
        setCategoryId(selectedOption.categoryId);
    };

    const handleDescriptionSuggestionSelect = (suggestion: Transaction) => {
        const selectedOption = categoryOptions.find((option) => option.categoryId === suggestion.category.id);
        if (!selectedOption) {
            return;
        }
        setCategoryId(selectedOption.categoryId);
    };

    const tags = useMemo(() => allTags.filter((tag) => tag.isActive || selectedTagIds.includes(tag.id)), [allTags, selectedTagIds]);
    const tagOptions = useMemo<TagOption[]>(
        () =>
            tags.map((tag) => ({
                id: tag.id,
                label: tag.name,
                searchText: tag.name,
                color: tag.color ?? null,
            })),
        [tags],
    );

    const setAmountInput = (value: string) => {
        const digits = extractCurrencyDigits(value);
        setAmountInputState(formatCurrencyFromDigits(digits));
        if (series) setInstallmentOverrides((current) => series.spreadTotal(parseCurrencyDigitsToNumber(digits), current));
    };

    const buildDraft = (statusOverride?: TransactionStatus) => {
        const numericValue = amountValue;
        if (!Number.isFinite(numericValue) || numericValue === 0) {
            return null;
        }
        const trimmedDescription = description.trim();

        if (!selectedCard) {
            return null;
        }

        const resolvedMode: TransactionMode = spendingMode === "installment" ? "installment" : spendingMode === "recurring" ? "recurring" : "single";
        const requiresInvoiceSelection = resolvedMode === "single" || resolvedMode === "installment";
        const selectedInvoiceOption = selectedResolvedInvoiceOption;
        if (requiresInvoiceSelection && (!invoiceId || !selectedInvoiceOption)) {
            return null;
        }

        const resolvedStatus: TransactionStatus = transaction?.status ?? "pending";
        const finalStatus = statusOverride ?? resolvedStatus;
        const parsedInstallmentCount = Number(installmentCountInput);
        const resolvedInstallmentCount = resolvedMode === "installment" && Number.isInteger(parsedInstallmentCount) && parsedInstallmentCount >= 2 ? parsedInstallmentCount : null;
        const resolvedIgnoredInstallmentsCount = resolvedMode === "installment" ? normalizeIgnoredInstallmentsCountInput(ignoredInstallmentsCountInput, resolvedInstallmentCount) : null;

        return {
            id: transaction ? undefined : spendingMode === "recurring" ? occurrenceId(`group-${draftTransactionId}`, 1) : draftTransactionId,
            groupId: !transaction && spendingMode === "recurring" ? `group-${draftTransactionId}` : undefined,
            type: "spending" as const,
            // The series sends the opened installment's amount plus every installment amount.
            value: series ? series.amounts(numericValue, installmentOverrides)[series.selectedIndex] ?? numericValue : numericValue,
            date: date || getLocalTodayDate(),
            inWallet: selectedCard.bankWalletId ?? "default",
            paymentMethod: "credit_card" as const,
            creditCardId: selectedCard.id,
            // Keep the invoice chosen in the form. Recurrence controls future
            // occurrences, but must not reroute this charge by date.
            invoiceId: selectedInvoiceOption?.invoice.id ?? transaction?.invoiceId ?? null,
            commitment,
            categoryId: categoryId || null,
            beneficiaryId: beneficiaryId || null,
            tagIds: selectedTagIds,
            description: trimmedDescription || "Compra no Cartao",
            status: finalStatus,
            notes: trimmedDescription || undefined,
            transactionMode: resolvedMode,
            installmentCount: resolvedInstallmentCount,
            installmentAmounts: series ? series.installmentAmounts(numericValue, installmentOverrides) : isInstallmentEdit ? null : customInstallmentAmounts(numericValue, resolvedInstallmentCount, installmentOverrides),
            ignoredInstallmentsCount: resolvedMode === "installment" ? resolvedIgnoredInstallmentsCount : undefined,
            recurrenceRule:
                resolvedMode === "recurring"
                    ? {
                          frequency: "monthly" as const,
                          end: recurrenceCountInput ? { type: "count" as const, count: Number(recurrenceCountInput) } : sourceGroup?.recurrenceRule?.end.type === "until" ? sourceGroup.recurrenceRule.end : { type: "never" as const },
                          interval: 1,
                          anchorDate: date || getLocalTodayDate(),
                          amount: Math.abs(numericValue),
                          tagIds: selectedTagIds,
                          excludedDates: [],
                          notes: trimmedDescription || null,
                      }
                    : null,
            recurrenceEndDate: null,
        };
    };

    const submit = async () => {
        const draft = buildDraft();
        if (!draft) {
            return false;
        }

        if (transaction) {
            await updateTransaction({
                transaction,
                draft,
                scope: editScope,
            });
            return true;
        }

        await addTransaction(draft);
        return true;
    };

    const remove = async () => {
        if (!transaction) {
            return false;
        }

        await deleteTransactionWithScope(transaction, editScope);
        return true;
    };

    const duplicate = async () => {
        const draft = buildDraft();
        if (!draft) {
            return false;
        }

        await addTransaction(duplicateTransactionDraft(draft));
        return true;
    };
    

    const ignore = async () => {
        if (!transaction) {
            return false;
        }

        const draft = buildDraft("skipped");
        if (!draft) {
            return false;
        }

        await updateTransaction({
            transaction,
            draft,
            scope: editScope,
        });
        return true;
    };

    const runAction = async (action: () => Promise<boolean>, persistDetails = false, completion: "close" | "continue" = "close") => {
        if (submitting) {
            return;
        }

        setSubmitting(true);
        setSubmitError("");

        try {
            if (!transactionSaved) {
                const success = await action();
                if (!success) {
                    setSubmitting(false);
                    return;
                }
            }

            if (persistDetails) {
                try {
                    await details.commit();
                } catch (detailsError) {
                    console.error("Failed to save card spending details:", detailsError);
                    setTransactionSaved(true);
                    setSubmitError("O gasto foi salvo, mas a anotação ou os anexos não. Tente novamente para concluir os detalhes.");
                    setSubmitting(false);
                    return;
                }
            }

            if (completion === "continue") {
                onSavedAndContinue();
                return;
            }
            closeModal();
            return;
        } catch (error) {
            console.error("Failed to submit card spending form:", error);
            setSubmitError(getTransactionSubmitErrorMessage(error));
        }

        setSubmitting(false);
    };

    return (
        <>
            <ModalPanel className="max-h-full p-0! sm:flex-row">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <header className="flex shrink-0 items-center justify-between gap-3 px-5 pt-4">
                        <TransactionTypeSwitch value="card" onChange={isEditing ? undefined : onTypeChange} disabled={submitting} />
                        {isEditing ? <h1 className="min-w-0 truncate text-sm uppercase opacity-50">{seriesEdit ? "Editando parcelamento" : isInstallmentEdit ? `Parcela ${transaction?.installmentNumber ?? 1} de ${sourceGroup?.installmentCount ?? 1}` : isSeriesTransaction ? "Editando gasto da série" : "Editando gasto no cartão"}</h1> : null}
                    </header>

                    <div className={`elegant-scrollbar mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 ${isEditing ? "pb-1" : "pb-5"}`} onKeyDown={(event) => handleSheetKeyDown(event, { submit: () => void runAction(submit, true), saveAndContinue: isEditing || transactionSaved ? undefined : () => void runAction(submit, true, "continue") })}>
                        {submitError && <Alert tone="error">{submitError}</Alert>}
                        <section>
                            <SheetAmount value={amountInput} onChange={setAmountInput} disabled={financialFieldsDisabled} />
                            {transaction && isInstallmentEdit && !series && spendingMode === "installment" && <InstallmentAmountHint transactionId={transaction.id} amountInput={amountInput} scope={editScope} />}
                            <div className="mt-3.5 flex flex-wrap items-center gap-2">
                                <SheetToggleChip
                                    label="Status do gasto"
                                    options={[
                                        { value: "posted", label: "Lançado", dotClassName: "bg-emerald-400", disabled: isFutureRecurringOccurrence, title: isFutureRecurringOccurrence ? "Ocorrências recorrentes futuras permanecem previstas até a data programada" : "Já compõe a fatura e o limite utilizado" },
                                        { value: "forecast", label: "Previsto", dotClassName: "bg-amber-300", title: "Ainda não foi efetivamente lançado no cartão" },
                                    ]}
                                    value={commitment}
                                    onChange={setCommitment}
                                    disabled={financialFieldsDisabled}
                                />
                                <DateField hideLabel chip chipPrefix="Compra em" triggerClassName={SHEET_CHIP_CLASS} value={date} onChange={setDate} shortcuts={DATE_SHORTCUTS} disabled={financialFieldsDisabled} />
                                <TransactionModeField chipClassName={SHEET_CHIP_CLASS} mode={spendingMode} installmentCountInput={installmentCountInput} onModeChange={setSpendingMode} onInstallmentCountChange={setInstallmentCountInput} recurrenceCountInput={recurrenceCountInput} onRecurrenceCountChange={setRecurrenceCountInput} hideInstallmentCount={isInstallmentEdit} disabled={financialFieldsDisabled || isInstallmentEdit} />
                            </div>
                        </section>

                        <SheetGroup title="O quê">
                            <SheetRow label="Descrição">
                                <DescriptionAutocomplete bare value={description} onChange={setDescription} onSuggestionSelect={handleDescriptionSuggestionSelect} transactions={transactions} type="spending" allowedCategoryIds={descriptionSuggestionCategoryIds} excludeTransactionId={transaction?.id} disabled={financialFieldsDisabled} />
                            </SheetRow>
                            <SheetRow label="Categoria">
                                <SingleSelectCombobox hideLabel label="Categoria" triggerClassName={SHEET_TRIGGER_CLASS} value={selectedCategoryOptionId} placeholder="Selecione uma categoria" emptyMessage="Nenhuma categoria disponível." options={categoryOptions} onChange={handleCategorySelect} renderOptionContent={(option) => <CategoryOptionContent option={option} />} disabled={financialFieldsDisabled} />
                            </SheetRow>
                            <SheetRow label="Beneficiário">
                                <SingleSelectCombobox hideLabel label="Beneficiário" triggerClassName={SHEET_TRIGGER_CLASS} value={beneficiaryId} placeholder="Selecione um beneficiário" emptyMessage="Nenhum beneficiário encontrado." options={beneficiaryOptions} onChange={setBeneficiaryId} renderOptionContent={(option) => <BeneficiaryOptionContent option={option} />} disabled={financialFieldsDisabled} />
                            </SheetRow>
                        </SheetGroup>

                        <SheetGroup title="De onde sai">
                            <SheetRow label="Cartão">
                                <SingleSelectCombobox hideLabel label="Cartão" triggerClassName={SHEET_TRIGGER_CLASS} value={creditCardId} placeholder="Selecione um cartão" emptyMessage="Nenhum cartão encontrado." options={creditCardOptions} onChange={setCreditCardId} renderOptionContent={(option) => <CreditCardOptionContent option={option} />} disabled={financialFieldsDisabled} />
                            </SheetRow>
                            <SheetRow label="Fatura">
                                <SingleSelectCombobox hideLabel label="Fatura" triggerClassName={SHEET_TRIGGER_CLASS} value={invoiceId} placeholder="Selecione uma fatura" emptyMessage="Nenhuma fatura disponível." options={invoiceOptions} filterOption={filterInvoiceOption} onChange={setInvoiceId} renderOptionContent={(option) => <InvoiceOptionContent option={option} />} disabled={financialFieldsDisabled} />
                            </SheetRow>
                            {isEditing && isSeriesTransaction && !isInstallmentEdit ? (
                                <SheetRow label="Aplicar em">
                                    <SingleSelectCombobox disableSearch hideLabel label="Aplicar edição em" triggerClassName={SHEET_TRIGGER_CLASS} value={editScope} placeholder="Selecione um escopo" emptyMessage="Nenhum escopo encontrado." options={EDIT_SCOPE_OPTIONS} onChange={(value) => setEditScope(value === "all" || value === "this_and_next" ? value : "single")} renderOptionContent={(option) => <EditScopeOptionContent option={option} />} renderSelectedContent={(option) => <EditScopeSelectedContent option={option} />} disabled={financialFieldsDisabled} />
                                </SheetRow>
                            ) : null}
                            {spendingMode === "installment" && !isInstallmentEdit ? (
                                <SheetRow label="Já pagas" meta="parcelas ignoradas">
                                    <input
                                        aria-label="Parcelas ignoradas"
                                        className="min-h-12 w-full bg-transparent font-mono text-sm text-white outline-none"
                                        inputMode="numeric"
                                        value={ignoredInstallmentsCountInput}
                                        onChange={(event) => setIgnoredInstallmentsCountInput(event.target.value.replace(/\D/g, ""))}
                                        onBlur={() => {
                                            const parsedInstallmentCount = Number(installmentCountInput);
                                            const resolvedInstallmentCount = Number.isInteger(parsedInstallmentCount) && parsedInstallmentCount >= 2 ? parsedInstallmentCount : null;
                                            setIgnoredInstallmentsCountInput(String(normalizeIgnoredInstallmentsCountInput(ignoredInstallmentsCountInput, resolvedInstallmentCount)));
                                        }}
                                        disabled={financialFieldsDisabled}
                                    />
                                </SheetRow>
                            ) : null}
                        </SheetGroup>

                        <SheetGroup title="Mais">
                            <SheetRow label="Tags">
                                <MultiSelectCombobox hideLabel triggerClassName={SHEET_TRIGGER_CLASS} label="Tags" values={selectedTagIds} placeholder="Nenhuma tag" emptyMessage="Nenhuma tag cadastrada." options={tagOptions} onChange={setSelectedTagIds} renderOptionContent={(option) => <TagOptionContent option={option} />} disabled={financialFieldsDisabled} />
                            </SheetRow>
                            {!seriesEdit && <TransactionDetailsRows details={details} disabled={submitting} />}
                        </SheetGroup>
                    </div>

                    {isEditing && (
                        <footer className="mt-4 flex shrink-0 flex-wrap gap-1 border-t border-white/[0.08] px-5 py-3.5">
                            {!(isInstallmentEdit && editScope === "this_and_next") && (
                                <ModalFooterAction
                                    onClick={() => (transaction && isInstallmentEdit && editScope === "all" ? handleContextAction(transaction, DELETE_ALL_INSTALLMENTS_ACTION) : void runAction(remove))}
                                    disabled={submitting || transactionSaved}
                                >
                                    <Trash2 size={15} /> {isInstallmentEdit && editScope === "all" ? "Excluir todas" : "Excluir"}
                                </ModalFooterAction>
                            )}
                            {!seriesEdit && (
                                <>
                                    <ModalFooterAction onClick={() => void runAction(duplicate)} disabled={submitting || transactionSaved}>
                                        <Copy size={15} /> Duplicar
                                    </ModalFooterAction>
                                    <ModalFooterAction onClick={() => void runAction(ignore, true)} disabled={submitting || transactionSaved}>
                                        <SquareSlash size={15} /> Ignorar
                                    </ModalFooterAction>
                                </>
                            )}
                        </footer>
                    )}
                </div>

                <SummaryPanel
                    onClose={closeModal}
                    closeDisabled={submitting}
                    actions={
                        <SummarySaveButtons
                            submitting={submitting}
                            justSaved={justSaved}
                            submitLabel={transactionSaved ? "Salvar detalhes" : spendingMode === "installment" && !isEditing && Number(installmentCountInput) >= 2 ? `Salvar ${Number(installmentCountInput)} parcelas` : "Salvar"}
                            onSubmit={() => void runAction(submit, true)}
                            onContinue={isEditing ? undefined : () => void runAction(submit, true, "continue")}
                            continueDisabled={transactionSaved}
                            hint={isEditing ? undefined : sheetSaveHint({ mode: spendingMode, installmentCount: installmentCountInput, recurrenceCount: recurrenceCountInput, perInvoice: true })}
                        />
                    }
                >
                    {/* Na edição a compra já ocupa o limite; na criação, só o lançado (não o previsto) ocupa. */}
                    <CardLimitImpact card={selectedCard} delta={!isEditing && commitment === "posted" ? amountValue : 0} note={isEditing ? "limite atual, já com esta compra" : commitment === "forecast" ? "previsto: só ocupa o limite quando lançar" : undefined} />
                    {installmentPlan ? <InstallmentPreviewPanel plan={installmentPlan} className="min-h-40" /> : null}
                </SummaryPanel>
            </ModalPanel>
        </>
    );
}

import { duplicateTransactionDraft } from "./duplicateTransactionDraft";
import { ModalPanel } from "../modal/ModalChrome";
import { Alert } from "../ui/Alert";
