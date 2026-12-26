import type { Transaction, TransactionStatus } from "../../../context/FinanceContext";
import type { TransactionGroup } from "../../../context/finance/domainTypes";
import { formatTransactionDate } from "../../transactions/transactionView";
import { Alert } from "../../ui/Alert";
import { PreviewFigure } from "../RegistryModal";
import { BulkRowList } from "./BulkRowList";
import { countChanged, formatRowAmount, isInvoicePayment, rowTitle, STATUS_LABEL, type BulkPatch } from "./bulkEditSummary";

/** Nomes dos valores escolhidos, como aparecem em cada linha. */
export interface BulkPatchNames {
    category?: string;
    beneficiary?: string;
    tags: Map<string, string>;
}

interface BulkEditPreviewProps {
    transactions: Transaction[];
    groups: TransactionGroup[];
    patch: BulkPatch;
    names: BulkPatchNames;
    /** Aviso de série (parcelas/recorrências), quando houver. */
    seriesWarning: string | null;
}

const PLURAL_STATE: Record<TransactionStatus, [string, string]> = {
    pending: ["pendente", "pendentes"],
    paid: ["paga", "pagas"],
    cancelled: ["cancelada", "canceladas"],
    skipped: ["ignorada", "ignoradas"],
};

const isEditing = (patch: BulkPatch) => Object.values(patch).some((value) => value !== undefined);

function describeUnchanged(total: number, changed: number, patch: BulkPatch): string | undefined {
    const onlyStatus = patch.status && !patch.categoryId && !patch.beneficiaryId && !patch.tagIdsToAdd ? patch.status : null;
    const unchanged = total - changed;
    if (unchanged === 0) return onlyStatus ? `passam a ${STATUS_LABEL[onlyStatus]}` : undefined;
    const state = onlyStatus ? PLURAL_STATE[onlyStatus] : ["assim", "assim"];
    return unchanged === 1 ? `1 já está ${state[0]}` : `${unchanged} já estão ${state[1]}`;
}

/** Segunda linha de cada transação: cinza o que já é, teal o que muda. */
function RowDetail({ transaction, patch, names }: { transaction: Transaction; patch: BulkPatch; names: BulkPatchNames }) {
    const parts: { text: string; changed: boolean }[] = [];
    if (transaction.type === "transfer") parts.push({ text: "transferência", changed: false });

    if (!isEditing(patch)) {
        if (transaction.type !== "transfer") parts.push({ text: transaction.category.label.split(" / ").pop() ?? "", changed: false });
        parts.push({ text: STATUS_LABEL[transaction.status], changed: false });
    } else if (isInvoicePayment(transaction)) {
        parts.push({ text: "pagamento de fatura, não muda", changed: false });
    } else if (countChanged([transaction], patch) === 0) {
        parts.splice(0, parts.length, { text: "já está assim", changed: false });
    } else {
        if (patch.categoryId) parts.push({ text: names.category ?? "", changed: transaction.categoryId !== patch.categoryId });
        if (patch.beneficiaryId) parts.push({ text: names.beneficiary ?? "", changed: transaction.beneficiaryId !== patch.beneficiaryId });
        if (patch.status) parts.push({ text: STATUS_LABEL[patch.status], changed: transaction.status !== patch.status });
        const added = patch.tagIdsToAdd?.filter((id) => !transaction.tagIds.includes(id)) ?? [];
        if (added.length > 0) parts.push({ text: added.map((id) => `+${names.tags.get(id) ?? ""}`).join(" "), changed: true });
    }

    return (
        <span className="block truncate text-xs text-white/40">
            {formatTransactionDate(transaction.date)}
            {parts.map((part, index) => (
                <span key={index}>
                    {" · "}
                    <span className={part.changed ? "text-accent-bright" : ""}>{part.text}</span>
                </span>
            ))}
        </span>
    );
}

export function BulkEditPreview({ transactions, groups, patch, names, seriesWarning }: BulkEditPreviewProps) {
    const editing = isEditing(patch);
    const changed = countChanged(transactions, patch);

    return (
        <>
            {editing ? (
                <PreviewFigure label="Vão mudar" value={`${changed} de ${transactions.length}`} sub={describeUnchanged(transactions.length, changed, patch)} />
            ) : (
                <p className="shrink-0 text-[13px] text-white/55" aria-live="polite">Nada muda ainda. Ligue um campo para ver como as transações vão ficar.</p>
            )}

            {editing && seriesWarning ? <Alert tone="warning" className="shrink-0">{seriesWarning}</Alert> : null}

            <BulkRowList
                transactions={transactions}
                heightClassName="max-h-[184px]"
                moreSuffix=", role para ver"
                renderRow={(transaction) => (
                    <div className="h-[46px] py-1.5">
                        <span className="flex justify-between gap-2.5">
                            <span className="truncate">{rowTitle(transaction, groups)}</span>
                            <span className="shrink-0 font-mono">{formatRowAmount(transaction)}</span>
                        </span>
                        <RowDetail transaction={transaction} patch={patch} names={names} />
                    </div>
                )}
            />
        </>
    );
}
