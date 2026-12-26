import { useState } from "react";
import { useFinanceActions, useFinanceCreditCardInvoices, type Transaction } from "../../../context/FinanceContext";
import type { TransactionGroup } from "../../../context/finance/domainTypes";
import { useModal } from "../../../context/ModalContext";
import { formatCurrencyBRL, formatTransactionDate } from "../../transactions/transactionView";
import { Alert } from "../../ui/Alert";
import { Button } from "../../ui/Button";
import { ModalStructure } from "../ModalStructure";
import { BulkRowList } from "./BulkRowList";
import { describeTotals, formatCycleLabel, formatRowAmount, isInvoicePayment, pluralTransactions, rowTitle } from "./bulkEditSummary";

interface BulkDeleteConfirmProps {
    transactions: Transaction[];
    groups: TransactionGroup[];
    partialSeries: Transaction[];
    onCancel: () => void;
    onDeleted?: () => void;
}

function describeSeries(partial: Transaction[], groups: TransactionGroup[]): string | null {
    if (partial.length === 0) return null;
    if (partial.length > 1) return "Das séries na seleção, só as linhas selecionadas são excluídas. As outras ficam.";
    const [item] = partial;
    const count = groups.find((group) => group.id === item.groupId)?.installmentCount;
    const what = item.installmentNumber && count ? `a parcela ${item.installmentNumber}/${count}` : `a ocorrência de ${formatTransactionDate(item.date)}`;
    return `Da série ${item.description || item.category.label}, só ${what} é excluída. As outras ficam.`;
}

export function BulkDeleteConfirm({ transactions, groups, partialSeries, onCancel, onDeleted }: BulkDeleteConfirmProps) {
    const { deleteTransactionsBulk } = useFinanceActions();
    const invoices = useFinanceCreditCardInvoices();
    const { closeModal } = useModal();
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const targets = transactions.filter((transaction) => !isInvoicePayment(transaction));
    const totals = describeTotals(targets);
    const singleType = totals.length === 1 ? targets[0].type : null;
    const total = targets.reduce((sum, transaction) => sum + transaction.value, 0);
    const warning = [describeSeries(partialSeries, groups), targets.length < transactions.length ? "Pagamentos de fatura ficam fora da exclusão." : null]
        .filter(Boolean)
        .join(" ");

    const describeFailure = (failure: unknown) => {
        const message = failure instanceof Error ? failure.message : "Não deu para excluir.";
        const paid = /fatura/i.test(message)
            ? invoices.find((invoice) => invoice.paidAmount > 0 && targets.some((transaction) => transaction.invoiceId === invoice.id))
            : undefined;
        const reason = paid ? `A fatura ${formatCycleLabel(paid.cycleKey)} ${paid.status === "paid" ? "já está paga" : "já tem pagamento"}.` : message;
        return `${reason} Nada foi excluído.`;
    };

    const handleDelete = async () => {
        setSubmitting(true);
        try {
            await deleteTransactionsBulk(targets.map((transaction) => transaction.id));
            onDeleted?.();
            closeModal();
        } catch (failure) {
            console.error("Failed to delete transactions in bulk:", failure);
            setError(describeFailure(failure));
            setSubmitting(false);
        }
    };

    return (
        <ModalStructure height="auto" width="440px">
            <div className="flex min-h-0 flex-col gap-4 rounded-2xl border border-white/[0.08] bg-surface p-5 text-white">
                <div>
                    <h2 className="text-xl">Excluir {pluralTransactions(targets.length)}?</h2>
                    {singleType ? (
                        <p className="mt-1 font-mono text-[32px] leading-tight">{singleType === "spending" ? "− " : ""}R$ {formatCurrencyBRL(total)}</p>
                    ) : (
                        <p className="mt-1 font-mono text-base">{totals.join(" · ")}</p>
                    )}
                </div>
                {error ? <Alert tone="error">{error}</Alert> : null}
                <div className={submitting ? "opacity-60" : ""}>
                    <BulkRowList
                        transactions={targets}
                        heightClassName="max-h-36"
                        renderRow={(transaction) => (
                            <span className="flex h-9 items-center justify-between gap-3">
                                <span className="truncate">{rowTitle(transaction, groups)}</span>
                                <span className="shrink-0 font-mono">{formatRowAmount(transaction)}</span>
                            </span>
                        )}
                    />
                </div>
                {warning && !error && !submitting ? <Alert tone="warning">{warning}</Alert> : null}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    {error ? (
                        <Button variant="secondary" onClick={closeModal}>Fechar</Button>
                    ) : (
                        <>
                            <Button variant="ghost" onClick={onCancel} disabled={submitting}>Cancelar</Button>
                            <Button variant="ghost" onClick={() => void handleDelete()} disabled={submitting || targets.length === 0} className="text-red-300! hover:bg-red-500/[0.12]!">
                                {submitting ? "Excluindo..." : `Excluir ${pluralTransactions(targets.length)}`}
                            </Button>
                        </>
                    )}
                </div>
            </div>
        </ModalStructure>
    );
}
