import { isTeamSplitEntry } from "../../context/finance/teamExpense";
import type { Transaction, TransactionGroup, TransactionSeriesScope, TransactionStatus } from "../../context/FinanceContext";

export type TransactionContextActionId = "open" | "edit_series" | "view_series" | "view_invoice" | "view_expenses" | "select" | "toggle_status" | "pay_today" | "post_card" | "post_card_today" | "ignore" | "duplicate" | "share" | "delete_single" | "delete_this_and_next" | "delete_all" | "view_in_personal" | "view_in_team" | "remove_from_team";

export interface TransactionContextAction {
    id: TransactionContextActionId;
    label: string;
    tone?: "default" | "danger";
    nextStatus?: TransactionStatus;
    scope?: TransactionSeriesScope;
}

export const DELETE_ALL_INSTALLMENTS_ACTION: TransactionContextAction = {
    id: "delete_all",
    label: "Excluir todas as parcelas",
    scope: "all",
    tone: "danger",
};

interface BuildTransactionContextActionsParams {
    transaction: Transaction;
    group: TransactionGroup | undefined;
    isSelected?: boolean;
    context?: "transactions" | "invoice";
    /** Pagamento de uma parte na equipe (aviso ligado a esta transação). */
    paysTeamShare?: boolean;
}

function isCreditCardSpending(transaction: Transaction): boolean {
    return transaction.type === "spending" && transaction.paymentMethod === "credit_card";
}

function isInvoicePayment(transaction: Transaction): boolean {
    return transaction.systemKind === "invoice_payment";
}

function getOpenLabel(transaction: Transaction, group: TransactionGroup | undefined): string {
    if (group?.transactionMode === "installment") {
        return "Abrir parcela";
    }

    if (isCreditCardSpending(transaction)) {
        return "Abrir compra";
    }

    if (transaction.type === "transfer") {
        return "Abrir transferência";
    }

    return "Abrir transação";
}

function getPaidLabel(transaction: Transaction): string {
    if (transaction.type === "income") {
        return "Marcar como recebida";
    }

    if (transaction.type === "transfer") {
        return "Marcar como concluída";
    }

    return "Marcar como paga";
}

function canShowPayTodayAction(transaction: Transaction): boolean {
    return (transaction.type === "spending" || transaction.type === "income") && transaction.status === "pending" && !isInvoicePayment(transaction) && !isCreditCardSpending(transaction);
}

function getIgnoreLabel(transaction: Transaction): string {
    if (isCreditCardSpending(transaction)) {
        return "Ignorar";
    }

    if (transaction.type === "income") {
        return "Ignorar";
    }

    if (transaction.type === "transfer") {
        return "Ignorar";
    }

    return "Ignorar";
}

function getDuplicateLabel(transaction: Transaction): string {
    if (isCreditCardSpending(transaction)) {
        return "Duplicar";
    }

    if (transaction.type === "income") {
        return "Duplicar";
    }

    if (transaction.type === "transfer") {
        return "Duplicar";
    }

    return "Duplicar";
}

function getSingleDeleteLabel(transaction: Transaction, group: TransactionGroup | undefined): string {
    if (group?.transactionMode === "installment") {
        return "Excluir essa parcela";
    }

    if (group?.transactionMode === "recurring") {
        return "Excluir apenas essa";
    }

    if (isCreditCardSpending(transaction)) {
        return "Excluir";
    }

    if (transaction.type === "transfer") {
        return "Excluir";
    }

    return "Excluir";
}

export function buildTransactionContextActions({ transaction, group, isSelected = false, context = "transactions", paysTeamShare = false }: BuildTransactionContextActionsParams): TransactionContextAction[] {
    const actions: TransactionContextAction[] = [
        {
            id: "open",
            label: getOpenLabel(transaction, group),
        },
    ];

    if (group?.transactionMode === "installment") {
        actions.push({ id: "edit_series", label: "Editar parcelamento" });
    }

    if (!isInvoicePayment(transaction)) {
        actions.push({
            id: "view_series",
            label: group?.transactionMode === "installment" ? "Visualizar parcelamento" : "Visualizar série",
        });
    }

    if (isTeamSplitEntry(group?.teamExpense) || paysTeamShare) {
        actions.push({ id: "view_in_team", label: "Ver na equipe" });
    }

    if (isInvoicePayment(transaction)) {
        actions.push({
            id: context === "invoice" ? "view_expenses" : "view_invoice",
            label: context === "invoice" ? "Ver nas despesas" : "Ver na fatura",
        });
    }

    if (!isInvoicePayment(transaction)) {
        actions.push({
            id: "select",
            label: isSelected ? "Desselecionar" : "Selecionar",
        });
    }

    if (isCreditCardSpending(transaction) && transaction.commitment === "forecast" && transaction.status === "pending") {
        actions.push({ id: "post_card", label: "Confirmar cobrança" }, { id: "post_card_today", label: "Confirmar cobrança hoje" });
    }

    if (canShowPayTodayAction(transaction)) {
        actions.push({
            id: "pay_today",
            label: transaction.type === "income" ? "Marcar como recebida hoje" : "Marcar como paga hoje",
            nextStatus: "paid",
        });
    }

    if (!isInvoicePayment(transaction) && transaction.status === "skipped") {
        actions.push({
            id: "toggle_status",
            label: isCreditCardSpending(transaction) ? "Voltar para fatura" : "Marcar como pendente",
            nextStatus: "pending",
        });
    } else if (!isInvoicePayment(transaction) && !isCreditCardSpending(transaction)) {
        actions.push({
            id: "toggle_status",
            label: transaction.status === "pending" ? getPaidLabel(transaction) : "Marcar como pendente",
            nextStatus: transaction.status === "pending" ? "paid" : "pending",
        });
    }

    if (!isInvoicePayment(transaction) && transaction.status !== "skipped") {
        actions.push({
            id: "ignore",
            label: getIgnoreLabel(transaction),
            nextStatus: "skipped",
        });
    }

    if (!isInvoicePayment(transaction)) {
        actions.push({
            id: "duplicate",
            label: getDuplicateLabel(transaction),
        });
    }

    if (!isInvoicePayment(transaction)) {
        actions.push({ id: "share", label: "Compartilhar" });
    }

    actions.push({
        id: "delete_single",
        label: getSingleDeleteLabel(transaction, group),
        scope: "single",
        tone: "danger",
    });

    if (group?.transactionMode === "installment") {
        actions.push(DELETE_ALL_INSTALLMENTS_ACTION);
    }

    if (group?.transactionMode === "recurring") {
        actions.push(
            {
                id: "delete_this_and_next",
                label: "Excluir essa e próximas",
                scope: "this_and_next",
                tone: "danger",
            },
            {
                id: "delete_all",
                label: "Excluir todas",
                scope: "all",
                tone: "danger",
            },
        );
    }

    return actions;
}
