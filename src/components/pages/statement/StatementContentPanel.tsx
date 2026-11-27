import { useEffect, useMemo, useState, type MouseEvent, type ReactNode, Fragment } from "react";
import { isTeamSplitEntry } from "../../../context/finance/teamExpense";
import { Banknote, CircleCheck, Clock, SkipForward, ChevronDown, ChevronsUpDown, ChevronUp, CreditCard as CreditCardIcon, Link, Repeat2, Users } from "lucide-react";
import { type Beneficiary, type CreditCard, type CreditCardInvoice, type Transaction, useFinanceBeneficiaries, useFinanceCategories, useFinanceSession, useFinanceTransactionGroups } from "../../../context/FinanceContext";
import { useModal } from "../../../context/ModalContext";
import { normalizeComparisonText } from "../../../context/finance/helpers";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";
import { useLocalPreferenceSection } from "../../../lib/localPreferences";
import { getTransactionCategoryDisplayLabel } from "../../../lib/transactionCategory";
import { useTeamBeneficiaryId } from "../../../context/team/TeamContext";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { TableColumnToggleBar } from "../../common/TableColumnToggleButton";
import { ColumnResizeHandle } from "../../common/ColumnResizeHandle";
import { normalizeColumnOrder, normalizeColumnWidths } from "../../common/tableColumnOrder";
import { WalletAvatar } from "../../common/WalletAvatar";
import { BulkTransactionEditModal } from "../../modal/BulkTransactionEditModal";
import { TransactionsFiltersPanel, type StatusFilterOption } from "../transactions/TransactionsFiltersPanel";
import {
    buildAdvancedFilterOptions,
    buildCategoryParentKeyMap,
    EMPTY_ADVANCED_FILTERS,
    hasActiveAdvancedFilters,
    matchesAdvancedFilters,
    STATUS_BADGE_CLASS,
    STATUS_LABELS,
    type AdvancedFilterValues,
} from "../transactions/transactionsPageShared";
import { BulkHeaderCheckbox, BulkRowCheckbox, FloatingTransactionBulkFooter } from "../../transactions/TransactionBulkSelectionControls";
import { TransactionDetailIndicators, useTransactionDetailFlags } from "../../transactions/TransactionDetailIndicators";
import { TransactionGoalLink } from "../../transactions/TransactionGoalLink";
import { TransactionTeamPaymentLink, useTeamPaymentExpenseOf } from "../../transactions/TransactionTeamPaymentLink";
import { TransactionContextMenu, type TransactionContextMenuState } from "../../transactions/TransactionContextMenu";
import { InfoTag } from "../../transactions/InfoTag";
import { buildTransactionContextActions, type TransactionContextAction } from "../../transactions/transactionContextActions";
import { formatCurrencyBRL, formatTransactionDate } from "../../transactions/transactionView";
import { isTransactionEligibleForBulkEdit, useTransactionBulkSelection } from "../../transactions/useTransactionBulkSelection";
import {
    formatCurrency,
    formatMonthLabel,
} from "./statementPageShared";

interface StatementContentPanelProps {
    selectedMonth: string;
    transactions: Transaction[];
    cardById: Map<string, CreditCard>;
    invoiceById: Map<string, CreditCardInvoice>;
    onAction: (transaction: Transaction, action: TransactionContextAction) => void;
    summaryAside?: ReactNode;
    highlightTransactionId?: string | null;
}

type StatementSortField = "status" | "wallet" | "date" | "description" | "category" | "beneficiary" | "value";
type StatementSortDirection = "asc" | "desc";
type StatementSortMode = `${StatementSortField}-${StatementSortDirection}`;
type StatementTransactionVisualStatus = "skipped" | "forecast" | "posted" | "payment";

type TableColumnKey = "status" | "wallet" | "date" | "description" | "category" | "tags" | "beneficiary" | "value";
const DEFAULT_COLUMN_ORDER: TableColumnKey[] = ["status", "wallet", "date", "description", "category", "tags", "beneficiary", "value"];

interface StatementTableViewPreferences {
    columnWidths: Partial<Record<TableColumnKey, number>>;
    sortMode: StatementSortMode;
    columnOrder: TableColumnKey[];
    searchQuery: string;
    showStatus: boolean;
    showWallet: boolean;
    showDate: boolean;
    showDescription: boolean;
    showCategory: boolean;
    showTags: boolean;
    showBeneficiary: boolean;
    showValue: boolean;
}

type ColumnVisibilityKey = Exclude<keyof StatementTableViewPreferences, "sortMode" | "searchQuery" | "columnOrder" | "columnWidths">;

const COLUMN_VISIBILITY_KEY: Record<TableColumnKey, ColumnVisibilityKey> = {
    status: "showStatus",
    wallet: "showWallet",
    date: "showDate",
    description: "showDescription",
    category: "showCategory",
    tags: "showTags",
    beneficiary: "showBeneficiary",
    value: "showValue",
};

const COLUMN_LABELS: Record<TableColumnKey, string> = {
    status: "Status",
    wallet: "Cartão",
    date: "Data",
    description: "Descrição",
    category: "Categoria",
    tags: "Tags",
    beneficiary: "Beneficiário",
    value: "Valor",
};

const STATEMENT_TABLE_VIEW_PREFERENCES_SECTION = "statement.table-view";
const DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES: StatementTableViewPreferences = {
    sortMode: "date-desc",
    columnOrder: DEFAULT_COLUMN_ORDER,
    columnWidths: {},
    searchQuery: "",
    showStatus: true,
    showWallet: true,
    showDate: true,
    showDescription: true,
    showCategory: true,
    showTags: true,
    showBeneficiary: true,
    showValue: true,
};


function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeStatementSortMode(value: unknown): StatementSortMode {
    return typeof value === "string" && /^(status|wallet|date|description|category|beneficiary|value)-(asc|desc)$/.test(value)
        ? (value as StatementSortMode)
        : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.sortMode;
}

function normalizeStatementTableViewPreferences(value: unknown): StatementTableViewPreferences {
    if (!isRecord(value)) {
        return DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES;
    }

    return {
        sortMode: normalizeStatementSortMode(value.sortMode),
        columnOrder: normalizeColumnOrder(value.columnOrder, DEFAULT_COLUMN_ORDER),
        columnWidths: normalizeColumnWidths(value.columnWidths, DEFAULT_COLUMN_ORDER),
        searchQuery: typeof value.searchQuery === "string" ? value.searchQuery : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.searchQuery,
        showStatus: typeof value.showStatus === "boolean" ? value.showStatus : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showStatus,
        showWallet: typeof value.showWallet === "boolean" ? value.showWallet : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showWallet,
        showDate: typeof value.showDate === "boolean" ? value.showDate : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showDate,
        showDescription: typeof value.showDescription === "boolean" ? value.showDescription : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showDescription,
        showCategory: typeof value.showCategory === "boolean" ? value.showCategory : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showCategory,
        showTags: typeof value.showTags === "boolean" ? value.showTags : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showTags,
        showBeneficiary: typeof value.showBeneficiary === "boolean" ? value.showBeneficiary : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showBeneficiary,
        showValue: typeof value.showValue === "boolean" ? value.showValue : DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES.showValue,
    };
}

interface SortableHeaderProps {
    label: string;
    field: StatementSortField;
    sortMode: StatementSortMode;
    align?: "left" | "right";
    resizeHandle?: ReactNode;
    onSortModeChange: (sortMode: StatementSortMode) => void;
}

interface StatementTransactionSnapshot {
    transaction: Transaction;
    transactionStatus: StatementTransactionVisualStatus | null;
    categoryLabel: string;
    cardName: string;
}

type FinanceTransactionGroup = ReturnType<typeof useFinanceTransactionGroups>[number];

type TransactionSeriesIndicator = { kind: "installment"; label: string } | { kind: "recurring" } | null;

function resolveTransactionSeriesIndicator(transaction: Transaction, group: FinanceTransactionGroup | undefined): TransactionSeriesIndicator {
    const installmentNumber = transaction.installmentNumber;
    const installmentCount = group?.installmentCount;

    if (Number.isInteger(installmentNumber) && Number.isInteger(installmentCount) && Number(installmentNumber) > 0 && Number(installmentCount) >= 2) {
        return {
            kind: "installment",
            label: `${Number(installmentNumber)}/${Number(installmentCount)}`,
        };
    }

    if (group?.transactionMode === "recurring") {
        return { kind: "recurring" };
    }

    return null;
}

const TRANSACTION_STATUS_SORT_ORDER: Record<StatementTransactionVisualStatus, number> = {
    posted: 0,
    forecast: 1,
    payment: 2,
    skipped: 3,
};

const TRANSACTION_STATUS_BADGE_CLASS: Record<StatementTransactionVisualStatus, string> = {
    posted: STATUS_BADGE_CLASS.paid,
    forecast: STATUS_BADGE_CLASS.pending,
    payment: "border-violet-400/25 bg-violet-500/10 text-violet-200",
    skipped: STATUS_BADGE_CLASS.skipped,
};

const TRANSACTION_STATUS_LABELS: Record<StatementTransactionVisualStatus, string> = {
    posted: "Lançado",
    forecast: "Previsto",
    payment: "Pagamento",
    skipped: STATUS_LABELS.skipped,
};

const TRANSACTION_STATUS_FILTER_ORDER: StatementTransactionVisualStatus[] = ["posted", "forecast", "payment", "skipped"];
const TRANSACTION_STATUS_FILTER_OPTIONS: StatusFilterOption[] = TRANSACTION_STATUS_FILTER_ORDER.map((status) => ({
    value: status,
    label: TRANSACTION_STATUS_LABELS[status],
    icon: { posted: CircleCheck, forecast: Clock, payment: Banknote, skipped: SkipForward }[status],
}));

const SORT_DEFAULT_DIRECTION: Record<StatementSortField, StatementSortDirection> = {
    status: "asc",
    wallet: "asc",
    date: "desc",
    description: "asc",
    category: "asc",
    beneficiary: "asc",
    value: "desc",
};

function getSortField(sortMode: StatementSortMode): StatementSortField {
    return sortMode.split("-")[0] as StatementSortField;
}

function getSortDirection(sortMode: StatementSortMode): StatementSortDirection {
    return sortMode.split("-")[1] as StatementSortDirection;
}

function buildSortMode(field: StatementSortField, direction: StatementSortDirection): StatementSortMode {
    return `${field}-${direction}`;
}

function getAriaSort(field: StatementSortField, sortMode: StatementSortMode): "ascending" | "descending" | "none" {
    if (getSortField(sortMode) !== field) {
        return "none";
    }

    return getSortDirection(sortMode) === "asc" ? "ascending" : "descending";
}

function SortableHeader({ label, field, sortMode, align = "left", resizeHandle, onSortModeChange }: SortableHeaderProps) {
    const active = getSortField(sortMode) === field;
    const direction = getSortDirection(sortMode);
    const ariaSort = getAriaSort(field, sortMode);

    const handleClick = () => {
        if (!active) {
            onSortModeChange(buildSortMode(field, SORT_DEFAULT_DIRECTION[field]));
            return;
        }

        onSortModeChange(buildSortMode(field, direction === "asc" ? "desc" : "asc"));
    };

    const Icon = !active ? ChevronsUpDown : direction === "asc" ? ChevronUp : ChevronDown;

    return (
        <th
            aria-sort={ariaSort}
            className={`relative overflow-hidden whitespace-nowrap border-b border-white/[0.08] px-3 py-2 text-[11px] uppercase tracking-[0.08em] text-white/45 ${align === "right" ? "text-right" : "text-left"}`}
        >
            <button
                type="button"
                onClick={handleClick}
                className={`group inline-flex w-full min-w-0 items-center gap-1 transition-colors hover:text-white/80 ${align === "right" ? "justify-end" : "justify-start"}`}
            >
                <span className="truncate uppercase">{label}</span>
                <Icon size={13} strokeWidth={2.25} aria-hidden className={`shrink-0 transition-colors ${active ? "text-white/85" : "text-white/20 group-hover:text-white/55"}`} />
            </button>
            {resizeHandle}
        </th>
    );
}

function compareByDateDesc(a: StatementTransactionSnapshot, b: StatementTransactionSnapshot): number {
    if (a.transaction.date === b.transaction.date) {
        return b.transaction.meta.criado_em.localeCompare(a.transaction.meta.criado_em);
    }

    return b.transaction.date.localeCompare(a.transaction.date);
}

function compareByDateAsc(a: StatementTransactionSnapshot, b: StatementTransactionSnapshot): number {
    if (a.transaction.date === b.transaction.date) {
        return a.transaction.meta.criado_em.localeCompare(b.transaction.meta.criado_em);
    }

    return a.transaction.date.localeCompare(b.transaction.date);
}

function compareByText(aValue: string, bValue: string): number {
    return aValue.localeCompare(bValue, "pt-BR", { sensitivity: "base" });
}

export function StatementContentPanel({
    selectedMonth,
    transactions,
    cardById,
    invoiceById,
    onAction,
    summaryAside,
    highlightTransactionId = null,
}: StatementContentPanelProps) {
    const beneficiaries = useFinanceBeneficiaries();
    const teamBeneficiaryId = useTeamBeneficiaryId();
    const categories = useFinanceCategories();
    const categoryParentKeyMap = useMemo(() => buildCategoryParentKeyMap(categories), [categories]);
    const transactionGroups = useFinanceTransactionGroups();
    const { user } = useFinanceSession();
    const detailFlags = useTransactionDetailFlags(user?.uid);
    const teamPaymentExpenseOf = useTeamPaymentExpenseOf();
    const { openModal } = useModal();
    const [viewPreferences, setViewPreferences] = useLocalPreferenceSection(
        user?.uid,
        STATEMENT_TABLE_VIEW_PREFERENCES_SECTION,
        DEFAULT_STATEMENT_TABLE_VIEW_PREFERENCES,
        normalizeStatementTableViewPreferences,
    );
    const [contextMenu, setContextMenu] = useState<TransactionContextMenuState | null>(null);
    const [selectionMode, setSelectionMode] = useState(false);
    const { sortMode, columnOrder, columnWidths, searchQuery, showStatus, showWallet, showDate, showDescription, showCategory, showTags, showBeneficiary, showValue } = viewPreferences;

    const setSortMode = (nextSortMode: StatementSortMode) => {
        setViewPreferences((current) => ({
            ...current,
            sortMode: nextSortMode,
        }));
    };

    // ponytail: advanced filters live only in component state; persist via viewPreferences if users ask.
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilterValues>(EMPTY_ADVANCED_FILTERS);
    const [selectedStatementStatus, setSelectedStatementStatus] = useState<"all" | StatementTransactionVisualStatus>("all");
    const setAdvancedFilter = <K extends keyof AdvancedFilterValues>(key: K, value: AdvancedFilterValues[K]) => {
        setAdvancedFilters((current) => ({ ...current, [key]: value }));
    };

    const setSearchQuery = (nextSearchQuery: string) => {
        setViewPreferences((current) => ({
            ...current,
            searchQuery: nextSearchQuery,
        }));
    };

    // Busca e filtros salvos não podem esconder a linha que a navegação pediu para destacar.
    useEffect(() => {
        if (!highlightTransactionId) {
            return;
        }

        setViewPreferences((current) => (current.searchQuery ? { ...current, searchQuery: "" } : current));
        setAdvancedFilters(EMPTY_ADVANCED_FILTERS);
        setSelectedStatementStatus("all");
    }, [highlightTransactionId, setViewPreferences]);

    const resizeHandle = (key: TableColumnKey) => (
        <ColumnResizeHandle
            onWidthChange={(width) => setViewPreferences((current) => ({ ...current, columnWidths: { ...current.columnWidths, [key]: width } }))}
            onReset={() =>
                setViewPreferences((current) => {
                    const nextWidths = { ...current.columnWidths };
                    delete nextWidths[key];
                    return { ...current, columnWidths: nextWidths };
                })
            }
        />
    );

    const toggleViewPreference = (key: ColumnVisibilityKey) => {
        setViewPreferences((current) => ({
            ...current,
            [key]: !current[key],
        }));
    };

    const beneficiariesById = useMemo(() => {
        const map = new Map<string, Beneficiary>();
        beneficiaries.forEach((beneficiary) => {
            map.set(beneficiary.id, beneficiary);
        });
        return map;
    }, [beneficiaries]);

    const transactionGroupsById = useMemo(() => {
        const map = new Map<string, FinanceTransactionGroup>();
        transactionGroups.forEach((group) => {
            map.set(group.id, group);
        });
        return map;
    }, [transactionGroups]);

    const transactionSnapshots = useMemo<StatementTransactionSnapshot[]>(
        () =>
            transactions.map((transaction) => {
                const paymentInvoice = transaction.paymentForInvoiceId ? invoiceById.get(transaction.paymentForInvoiceId) : null;
                const linkedCardId = transaction.creditCardId ?? transaction.invoicePaymentMeta?.creditCardId ?? paymentInvoice?.creditCardId ?? null;
                return {
                    transaction,
                    transactionStatus:
                        transaction.systemKind === "invoice_payment"
                            ? "payment"
                            : transaction.status === "skipped"
                            ? "skipped"
                            : transaction.commitment === "forecast"
                              ? "forecast"
                              : "posted",
                    categoryLabel: getTransactionCategoryDisplayLabel(transaction.category),
                    cardName: linkedCardId ? (cardById.get(linkedCardId)?.name ?? "") : "",
                };
            }),
        [cardById, invoiceById, transactions],
    );

    const advancedFilterOptions = useMemo(() => buildAdvancedFilterOptions(transactions, categories), [transactions, categories]);

    const filteredTransactionSnapshots = useMemo(() => {
        const normalizedSearch = searchQuery.trim() ? normalizeComparisonText(searchQuery) : "";

        return transactionSnapshots.filter((snapshot) => {
            if (selectedStatementStatus !== "all" && snapshot.transactionStatus !== selectedStatementStatus) {
                return false;
            }
            if (!matchesAdvancedFilters(snapshot.transaction, advancedFilters, categoryParentKeyMap)) {
                return false;
            }
            if (!normalizedSearch) {
                return true;
            }
            const cardName = snapshot.transaction.creditCardId ? (cardById.get(snapshot.transaction.creditCardId)?.name ?? "") : "";
            const searchSource = [snapshot.transaction.description || "", snapshot.transaction.beneficiary, snapshot.categoryLabel, cardName, ...snapshot.transaction.tags.map((tag) => tag.name)].join(
                " ",
            );

            return normalizeComparisonText(searchSource).includes(normalizedSearch);
        });
    }, [advancedFilters, cardById, categoryParentKeyMap, selectedStatementStatus, searchQuery, transactionSnapshots]);

    const sortedTransactionSnapshots = useMemo(() => {
        const field = getSortField(sortMode);
        const direction = getSortDirection(sortMode);

        const sorted = [...filteredTransactionSnapshots].sort((a, b) => {
            if (field === "status") {
                const aStatusValue = a.transactionStatus ? TRANSACTION_STATUS_SORT_ORDER[a.transactionStatus] : Number.MAX_SAFE_INTEGER;
                const bStatusValue = b.transactionStatus ? TRANSACTION_STATUS_SORT_ORDER[b.transactionStatus] : Number.MAX_SAFE_INTEGER;
                const statusComparison = aStatusValue - bStatusValue;
                if (statusComparison !== 0) {
                    return direction === "asc" ? statusComparison : -statusComparison;
                }
                return compareByDateDesc(a, b);
            }

            if (field === "date") {
                return direction === "asc" ? compareByDateAsc(a, b) : compareByDateDesc(a, b);
            }

            if (field === "description") {
                const descriptionComparison = compareByText(a.transaction.description || "Sem descricao", b.transaction.description || "Sem descricao");
                if (descriptionComparison !== 0) {
                    return direction === "asc" ? descriptionComparison : -descriptionComparison;
                }
                return compareByDateDesc(a, b);
            }

            if (field === "wallet") {
                const cardComparison = compareByText(a.cardName, b.cardName);
                if (cardComparison !== 0) {
                    return direction === "asc" ? cardComparison : -cardComparison;
                }
                return compareByDateDesc(a, b);
            }

            if (field === "category") {
                const categoryComparison = compareByText(a.categoryLabel, b.categoryLabel);
                if (categoryComparison !== 0) {
                    return direction === "asc" ? categoryComparison : -categoryComparison;
                }
                return compareByDateDesc(a, b);
            }

            if (field === "beneficiary") {
                const beneficiaryComparison = compareByText(a.transaction.beneficiary.trim(), b.transaction.beneficiary.trim());
                if (beneficiaryComparison !== 0) {
                    return direction === "asc" ? beneficiaryComparison : -beneficiaryComparison;
                }
                return compareByDateDesc(a, b);
            }

            const valueComparison = a.transaction.value - b.transaction.value;
            if (valueComparison !== 0) {
                return direction === "asc" ? valueComparison : -valueComparison;
            }

            return compareByDateDesc(a, b);
        });

        return sorted;
    }, [filteredTransactionSnapshots, sortMode]);
    const displayedTransactions = useMemo(() => sortedTransactionSnapshots.map((snapshot) => snapshot.transaction), [sortedTransactionSnapshots]);
    const bulkSelection = useTransactionBulkSelection(displayedTransactions);

    const contextTransaction = useMemo(
        () => sortedTransactionSnapshots.find((snapshot) => snapshot.transaction.id === contextMenu?.transactionId)?.transaction ?? null,
        [contextMenu?.transactionId, sortedTransactionSnapshots],
    );
    const contextActions = useMemo(
        () =>
            contextTransaction
                ? buildTransactionContextActions({
                      transaction: contextTransaction,
                      group: transactionGroupsById.get(contextTransaction.groupId),
                      isSelected: bulkSelection.selectedIdSet.has(contextTransaction.id),
                      context: "invoice",
                      paysTeamShare: Boolean(teamPaymentExpenseOf(contextTransaction.id)),
                  })
                : [],
        [bulkSelection.selectedIdSet, contextTransaction, teamPaymentExpenseOf, transactionGroupsById],
    );

    useEffect(() => {
        if (contextMenu && !contextTransaction) {
            setContextMenu(null);
        }
    }, [contextMenu, contextTransaction]);

    useEffect(() => {
        if (selectionMode && bulkSelection.selectedCount < 1) {
            setSelectionMode(false);
        }
    }, [bulkSelection.selectedCount, selectionMode]);

    const handleRowContextMenu = (event: MouseEvent<HTMLTableRowElement>, transaction: Transaction) => {
        event.preventDefault();
        setContextMenu({
            transactionId: transaction.id,
            x: event.clientX,
            y: event.clientY,
        });
    };

    const handleSelectAction = (action: TransactionContextAction) => {
        if (!contextTransaction) {
            return;
        }

        setContextMenu(null);
        if (action.id === "select") {
            setSelectionMode(true);
            bulkSelection.toggleTransaction(contextTransaction.id);
            return;
        }

        onAction(contextTransaction, action);
    };

    const selectedTransactions = useMemo(() => displayedTransactions.filter((transaction) => bulkSelection.selectedIdSet.has(transaction.id)), [bulkSelection.selectedIdSet, displayedTransactions]);
    const selectedTransactionsTotal = useMemo(() => selectedTransactions.reduce((sum, transaction) => sum + transaction.value, 0), [selectedTransactions]);

    const handleClearBulkSelection = () => {
        bulkSelection.clearSelection();
        setSelectionMode(false);
    };

    const handleOpenBulkEdit = () => {
        if (selectedTransactions.length < 1) {
            return;
        }

        openModal(<BulkTransactionEditModal transactions={selectedTransactions} context="invoice" onApplied={handleClearBulkSelection} />);
    };

    const handleRowClick = (transaction: Transaction) => {
        if (!selectionMode || !isTransactionEligibleForBulkEdit(transaction)) {
            return;
        }

        bulkSelection.toggleTransaction(transaction.id);
    };

    const invoiceMonthLabel = useMemo(() => {
        return formatMonthLabel(selectedMonth);
    }, [selectedMonth]);

    const canCreateCardSpending = cardById.size > 0;
    return (
        <div className="flex flex-col gap-3">
            <TransactionsFiltersPanel
                showAdvancedFilters={showAdvancedFilters}
                searchQuery={searchQuery}
                {...advancedFilters}
                {...advancedFilterOptions}
                selectedStatus={selectedStatementStatus}
                statusOptions={TRANSACTION_STATUS_FILTER_OPTIONS}
                hasAdvancedFilters={hasActiveAdvancedFilters(advancedFilters) || selectedStatementStatus !== "all"}
                onToggleAdvancedFilters={() => setShowAdvancedFilters((current) => !current)}
                onClearAdvancedFilters={() => {
                    setAdvancedFilters(EMPTY_ADVANCED_FILTERS);
                    setSelectedStatementStatus("all");
                }}
                onSearchQueryChange={setSearchQuery}
                onCategoryChange={(value) => setAdvancedFilter("selectedCategoryKey", value)}
                onBeneficiaryChange={(value) => setAdvancedFilter("selectedBeneficiary", value)}
                onStatusChange={(value) => setSelectedStatementStatus(TRANSACTION_STATUS_FILTER_ORDER.find((status) => status === value) ?? "all")}
                onMinAmountChange={(value) => setAdvancedFilter("minAmount", value)}
                onMaxAmountChange={(value) => setAdvancedFilter("maxAmount", value)}
                onTagToggle={(tagId) =>
                    setAdvancedFilters((current) => ({
                        ...current,
                        selectedTagIds: current.selectedTagIds.includes(tagId) ? current.selectedTagIds.filter((id) => id !== tagId) : [...current.selectedTagIds, tagId],
                    }))
                }
            />

            <div className="flex w-full min-w-0 flex-col gap-3 lg:flex-row lg:items-start">
                <section
                    className="min-w-0 flex-1 rounded-2xl finance-surface"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4">
                        <div className="flex flex-wrap items-center gap-3">
                            <h2 className="text-base font-semibold uppercase text-white">
                                Fatura <span className="mx-1.5 font-normal text-white/25">·</span><span className="font-normal capitalize text-white/45">{invoiceMonthLabel}</span>
                            </h2>
                            <span className="text-xs text-white/40">
                                {sortedTransactionSnapshots.length} {sortedTransactionSnapshots.length === 1 ? "lançamento" : "lançamentos"}
                                <span className="mx-1.5 text-white/20">|</span>
                                <span className="font-medium text-white/75">
                                    {formatCurrency(sortedTransactionSnapshots.reduce((sum, { transaction }) => sum + (transaction.systemKind === "invoice_payment" ? -transaction.value : transaction.value), 0))}
                                </span>
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <TableColumnToggleBar
                                columns={columnOrder.map((key) => ({ key, label: COLUMN_LABELS[key], active: viewPreferences[COLUMN_VISIBILITY_KEY[key]] }))}
                                order={columnOrder}
                                onToggle={(key) => toggleViewPreference(COLUMN_VISIBILITY_KEY[key])}
                                onOrderChange={(nextOrder) => setViewPreferences((current) => ({ ...current, columnOrder: nextOrder }))}
                            />
                        </div>
                    </div>

                    {sortedTransactionSnapshots.length < 1 ? (
                        <div className="mx-4 mb-4 rounded-xl border border-dashed border-white/[0.1] px-4 py-10 text-center">
                            <p className="text-sm text-white/70">Nenhuma compra encontrada para {invoiceMonthLabel}.</p>
                            <p className="mt-1 text-xs text-white/40">{canCreateCardSpending ? "Troque o mês ou o cartão para ver outras faturas." : "Cadastre um cartão para lançar gastos em fatura."}</p>
                        </div>
                    ) : (
                        <div className="elegant-scrollbar min-w-0 overflow-x-auto px-2 pb-2">
                            <table className="finance-table w-full max-w-full table-fixed border-separate border-spacing-0 text-sm text-white/85">
                                <colgroup>
                                    {selectionMode && <col className="w-[4%]" />}
                                    {columnOrder.map((column) => (
                                        <Fragment key={column}>
                                            {({
                                                status: showStatus && <col style={{ width: `${columnWidths.status ?? 12}%` }} />,
                                                wallet: showWallet && <col style={{ width: `${columnWidths.wallet ?? 14}%` }} />,
                                                date: showDate && <col style={{ width: `${columnWidths.date ?? 10}%` }} />,
                                                description: showDescription && <col />,
                                                category: showCategory && <col style={{ width: `${columnWidths.category ?? 14}%` }} />,
                                                tags: showTags && <col style={{ width: `${columnWidths.tags ?? 10}%` }} />,
                                                beneficiary: showBeneficiary && <col style={{ width: `${columnWidths.beneficiary ?? 13}%` }} />,
                                                value: showValue && <col style={{ width: `${columnWidths.value ?? 12}%` }} />,
                                            } satisfies Record<TableColumnKey, ReactNode>)[column]}
                                        </Fragment>
                                    ))}
                                </colgroup>
                                <thead>
                                    <tr>
                                        {selectionMode && (
                                            <th className="border-b border-white/[0.08] px-3 py-2 text-left">
                                                <BulkHeaderCheckbox
                                                    checked={bulkSelection.allVisibleSelected}
                                                    indeterminate={bulkSelection.someVisibleSelected && !bulkSelection.allVisibleSelected}
                                                    disabled={bulkSelection.eligibleCount < 1}
                                                    onChange={bulkSelection.toggleAllVisible}
                                                />
                                            </th>
                                        )}
                                        {columnOrder.map((column) => (
                                            <Fragment key={column}>
                                                {({
                                                    status: showStatus && <SortableHeader label="Status" field="status" sortMode={sortMode} resizeHandle={resizeHandle("status")} onSortModeChange={setSortMode} />,
                                                    wallet: showWallet && <SortableHeader label="Cartão" field="wallet" sortMode={sortMode} resizeHandle={resizeHandle("wallet")} onSortModeChange={setSortMode} />,
                                                    date: showDate && <SortableHeader label="Data" field="date" sortMode={sortMode} resizeHandle={resizeHandle("date")} onSortModeChange={setSortMode} />,
                                                    description: showDescription && <SortableHeader label="Descrição" field="description" sortMode={sortMode} onSortModeChange={setSortMode} />,
                                                    category: showCategory && <SortableHeader label="Categoria" field="category" sortMode={sortMode} resizeHandle={resizeHandle("category")} onSortModeChange={setSortMode} />,
                                                    tags: showTags && (
                                                <th className="relative overflow-hidden whitespace-nowrap border-b border-white/[0.08] px-3 py-2 text-left text-[11px] uppercase tracking-[0.08em] text-white/45">
                                                    Tags
                                                    {resizeHandle("tags")}
                                                </th>
                                            ),
                                                    beneficiary: showBeneficiary && <SortableHeader label="Beneficiário" field="beneficiary" sortMode={sortMode} resizeHandle={resizeHandle("beneficiary")} onSortModeChange={setSortMode} />,
                                                    value: showValue && <SortableHeader label="Valor" field="value" sortMode={sortMode} align="right" resizeHandle={resizeHandle("value")} onSortModeChange={setSortMode} />,
                                                } satisfies Record<TableColumnKey, ReactNode>)[column]}
                                            </Fragment>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {sortedTransactionSnapshots.map(({ transaction, transactionStatus, categoryLabel }) => {
                                        const group = transactionGroupsById.get(transaction.groupId);
                                        const seriesIndicator = resolveTransactionSeriesIndicator(transaction, group);
                                        const paymentInvoice = transaction.paymentForInvoiceId ? invoiceById.get(transaction.paymentForInvoiceId) : null;
                                        const linkedCardId = transaction.creditCardId ?? transaction.invoicePaymentMeta?.creditCardId ?? paymentInvoice?.creditCardId ?? null;
                                        const creditCard = linkedCardId ? cardById.get(linkedCardId) : null;
                                        const isInvoicePayment = transaction.systemKind === "invoice_payment";
                                        const CategoryIcon = getCategoryIconComponent(transaction.category.icon, transaction.category.type);
                                        const categoryColor = transaction.category.color ?? "#9CA3AF";
                                        const categoryBackground = `${categoryColor}22`;
                                        const beneficiary = transaction.beneficiaryId ? beneficiariesById.get(transaction.beneficiaryId) : null;
                                        const visibleTags = transaction.tags.slice(0, 2);
                                        const hiddenTagsCount = Math.max(transaction.tags.length - visibleTags.length, 0);
                                        const canBulkEdit = isTransactionEligibleForBulkEdit(transaction);
                                        const isSelected = bulkSelection.selectedIdSet.has(transaction.id);

                                        return (
                                            <tr
                                                key={transaction.id}
                                                data-transaction-id={transaction.id}
                                                onClick={() => handleRowClick(transaction)}
                                                onContextMenu={(event) => handleRowContextMenu(event, transaction)}
                                                className={`${selectionMode && canBulkEdit ? "cursor-pointer" : "cursor-context-menu"} transition-colors ${
                                                    selectionMode && !canBulkEdit ? "opacity-45" : ""
                                                }`}
                                                aria-selected={selectionMode ? isSelected : undefined}
                                            >
                                                {selectionMode && (
                                                    <td className="border-b border-white/[0.04] px-3 py-2.5">
                                                        <BulkRowCheckbox
                                                            checked={isSelected}
                                                            disabled={!canBulkEdit}
                                                            title={canBulkEdit ? "Selecionar transacao" : "Pagamentos de fatura nao podem ser editados em massa"}
                                                            onChange={() => bulkSelection.toggleTransaction(transaction.id)}
                                                        />
                                                    </td>
                                                )}
                                                {columnOrder.map((column) => (
                                                    <Fragment key={column}>
                                                        {({
                                                            status: showStatus && (
                                                        <td className="overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5 text-white/70">
                                                            <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
                                                                {transactionStatus ? (
                                                                    <span
                                                                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]/4 font-medium ${TRANSACTION_STATUS_BADGE_CLASS[transactionStatus]}`}
                                                                    >
                                                                        {TRANSACTION_STATUS_LABELS[transactionStatus]}
                                                                    </span>
                                                                ) : (
                                                                    "--"
                                                                )}
                                                                {seriesIndicator?.kind === "installment" && <InfoTag small>{seriesIndicator.label}</InfoTag>}
                                                                {seriesIndicator?.kind === "recurring" && (
                                                                    <span className="inline-flex shrink-0 text-white/45" role="img" title="Transacao recorrente" aria-label="Transacao recorrente">
                                                                        <Repeat2 strokeWidth={2} size={15} />
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                    ),
                                                            wallet: showWallet && (
                                                        <td className="overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5">
                                                            <div className="flex min-w-0 max-w-full items-center gap-2">
                                                                {creditCard ? (
                                                                    <WalletAvatar wallet={creditCard} className="h-8 w-8 rounded-md border border-white/[0.1]" iconSize={16} iconStrokeWidth={1.8} />
                                                                ) : (
                                                                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.12] bg-white/[0.03] text-white/45">
                                                                        <CreditCardIcon size={16} />
                                                                    </span>
                                                                )}
                                                                <span className="truncate text-white/75">{creditCard?.name ?? "--"}</span>
                                                            </div>
                                                        </td>
                                                    ),
                                                            date: showDate && (
                                                        <td className="overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5">
                                                            <span className="font-medium text-white/85">{formatTransactionDate(transaction.date, "dd")}</span>
                                                            <span className="text-white/40">{formatTransactionDate(transaction.date, "/MM/yyyy")}</span>
                                                        </td>
                                                    ),
                                                            description: showDescription && (
                                                        <td className="truncate border-b border-white/[0.04] px-3 py-2.5 text-[14px] font-medium text-white">
                                                            <div className="flex min-w-0 max-w-full items-center gap-1.5">
                                                                <span className="truncate">{transaction.description || "Sem descricao"}</span>
                                                                <TransactionDetailIndicators flags={detailFlags} transactionId={transaction.id} />
                                                                <TransactionGoalLink transaction={transaction} />
                                                                <TransactionTeamPaymentLink transactionId={transaction.id} />
                                                                {isTeamSplitEntry(group?.teamExpense) && (
                                                                    <span className="inline-flex shrink-0 text-sky-300" role="img" title="Despesa da equipe" aria-label="Despesa da equipe">
                                                                        <Users size={13} />
                                                                    </span>
                                                                )}
                                                                {isInvoicePayment && (
                                                                    <span className="inline-flex shrink-0 text-violet-300" role="img" title="Pagamento vinculado à fatura" aria-label="Pagamento vinculado à fatura">
                                                                        <Link size={13} />
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                    ),
                                                            category: showCategory && (
                                                        <td className="overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5 text-white/70">
                                                            <div className="flex min-w-0 max-w-full items-center gap-2">
                                                                <span
                                                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                                                                    style={{ color: categoryColor, backgroundColor: categoryBackground }}
                                                                >
                                                                    <CategoryIcon size={14} />
                                                                </span>
                                                                <span className="truncate">{categoryLabel}</span>
                                                            </div>
                                                        </td>
                                                    ),
                                                            tags: showTags && (
                                                        <td className="overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5 text-white/70">
                                                            {visibleTags.length < 1 ? (
                                                                <span className="text-white/25">—</span>
                                                            ) : (
                                                                <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-hidden">
                                                                    {visibleTags.map((tag) => (
                                                                        <span
                                                                            key={tag.id}
                                                                            className="min-w-0 max-w-[96px] truncate rounded-md px-2 py-0.5 text-[11px]/4 font-medium uppercase text-white/80"
                                                                            style={{ backgroundColor: `${tag.color ?? "#64748B"}26` }}
                                                                        >
                                                                            {tag.name}
                                                                        </span>
                                                                    ))}
                                                                    {hiddenTagsCount > 0 && (
                                                                        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-white/55">
                                                                            +{hiddenTagsCount}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>
                                                    ),
                                                            beneficiary: showBeneficiary && (
                                                        <td className="overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5">
                                                            <div className="flex min-w-0 max-w-full items-center gap-2 text-white/70">
                                                                <BeneficiaryAvatar
                                                                    beneficiary={{
                                                                        name: beneficiary?.name ?? transaction.beneficiary,
                                                                        avatarImage: beneficiary?.avatarImage ?? null,
                                                                        avatarColor: beneficiary?.avatarColor ?? "#374151",
                                                                    }}
                                                                        isTeam={Boolean(beneficiary) && beneficiary?.id === teamBeneficiaryId}
                                                                />
                                                                <span className="truncate">{(beneficiary?.name ?? transaction.beneficiary).trim().split(/\s+/)[0]}</span>
                                                            </div>
                                                        </td>
                                                    ),
                                                            value: showValue && (
                                                        <td className={`overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5 text-right font-semibold ${isInvoicePayment ? "text-emerald-300" : "text-red-400"}`}>
                                                            <span className="mr-1 text-xs font-normal opacity-50">R$</span>
                                                            {formatCurrencyBRL(isInvoicePayment ? -transaction.value : transaction.value)}
                                                        </td>
                                                    ),
                                                        } satisfies Record<TableColumnKey, ReactNode>)[column]}
                                                    </Fragment>
                                                ))}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            <FloatingTransactionBulkFooter
                                selectedCount={bulkSelection.selectedCount}
                                selectedAmount={formatCurrencyBRL(selectedTransactionsTotal)}
                                onEdit={handleOpenBulkEdit}
                                onClear={handleClearBulkSelection}
                            />
                            <TransactionContextMenu state={contextMenu} actions={contextActions} onSelect={handleSelectAction} onClose={() => setContextMenu(null)} />
                        </div>
                    )}
                </section>

                {summaryAside ? <div className="w-full lg:w-64 lg:shrink-0">{summaryAside}</div> : null}
            </div>
        </div>
    );
}
