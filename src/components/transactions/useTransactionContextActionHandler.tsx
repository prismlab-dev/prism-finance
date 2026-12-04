import type { Transaction } from "../../context/FinanceContext";
import { useFinanceActions, useFinanceCreditCardInvoices, useFinanceCreditCards, useFinanceWallets } from "../../context/FinanceContext";
import { getMonthKeyFromDateValue } from "../../context/financeTypes";
import { getLocalTodayDate } from "../../lib/localDate";
import { getTransactionCategoryDisplayLabel } from "../../lib/transactionCategory";
import { useModal } from "../../context/ModalContext";
import { buildTransactionLink, usePage } from "../../context/PageContext";
import { useNavigate } from "react-router-dom";
import { useTeamPaymentExpenseOf } from "./TransactionTeamPaymentLink";
import { ConfirmActionModal } from "../modal/ConfirmActionModal";
import { EditTransaction } from "../modal/EditTransaction";
import { AddCardSpending } from "../modal/AddCardSpending";
import { AddTransactionModal } from "../modal/AddTransaction";
import { AddTransferModal } from "../modal/AddTransferModal";
import { TransactionSeriesModal } from "../modal/TransactionSeriesModal";
import { buildDeleteTransactionImpactPreview, useDeleteTransactionImpactData } from "./deleteTransactionImpact";
import type { TransactionContextAction } from "./transactionContextActions";
import { ShareTransactionModal } from "./ShareTransactionModal";
import { resolveTransactionWallet } from "./transactionView";
import { buildDuplicateTransactionPrefill, buildDuplicateTransferPrefill } from "./duplicateTransactionPrefill";

function getTransactionDisplayLabel(transaction: Transaction): string {
    return transaction.description.trim() || getTransactionCategoryDisplayLabel(transaction.category);
}

function getDeleteTitle(action: TransactionContextAction): string {
    if (action.scope === "all") {
        return "Excluir série?";
    }

    if (action.scope === "this_and_next") {
        return "Excluir esta e as próximas?";
    }

    return "Excluir transação?";
}

function getDeleteDescription(transaction: Transaction, action: TransactionContextAction, isInstallment: boolean): string {
    const label = getTransactionDisplayLabel(transaction);

    if (transaction.systemKind === "invoice_payment") {
        return `Essa ação remove "${label}" e reverte o pagamento vinculado na fatura.`;
    }

    if (action.scope === "all" && isInstallment) {
        return `Essa ação remove todas as parcelas de "${label}" em definitivo, inclusive as pagas e as ignoradas.`;
    }

    if (action.scope === "all") {
        return `Essa ação encerra a série de "${label}" e remove as ocorrências futuras. O histórico pago ou consolidado é preservado.`;
    }

    if (action.scope === "this_and_next") {
        return `Essa ação encerra "${label}" a partir desta ocorrência. O histórico pago ou consolidado é preservado.`;
    }

    return `Essa ação remove "${label}" em definitivo.`;
}

function getStatusDescription(transaction: Transaction, action: TransactionContextAction): string {
    const label = getTransactionDisplayLabel(transaction);

    if (action.id === "pay_today") {
        return `Registra hoje o ${transaction.type === "income" ? "recebimento" : "pagamento"} de "${label}" e atualiza a data da ocorrência.`;
    }

    if (action.nextStatus === "skipped") {
        return `Essa ação ignora "${label}" nos cálculos e atualiza os saldos ou faturas vinculadas.`;
    }

    if (action.nextStatus === "paid") {
        return `Essa ação marca "${label}" como paga e atualiza os saldos.`;
    }

    return `Essa ação volta "${label}" para pendente e remove o lançamento de saldo vinculado.`;
}

export function useTransactionContextActionHandler() {
    const { deleteTransactionWithScope, setTransactionStatus, markTransactionAsPaid, updateTransaction } = useFinanceActions();
    const creditCardInvoices = useFinanceCreditCardInvoices();
    const creditCards = useFinanceCreditCards();
    const wallets = useFinanceWallets();
    const { openModal } = useModal();
    const { goToPage } = usePage();
    const navigate = useNavigate();
    const teamPaymentExpenseOf = useTeamPaymentExpenseOf();
    const deleteImpactData = useDeleteTransactionImpactData();

    return (transaction: Transaction, action: TransactionContextAction) => {
        if (action.id === "open") {
            openModal(<EditTransaction transaction={transaction} />);
            return;
        }

        if (action.id === "edit_series") {
            openModal(<EditTransaction transaction={transaction} seriesEdit />);
            return;
        }

        if (action.id === "view_series") {
            openModal(<TransactionSeriesModal transaction={transaction} />);
            return;
        }

        if (action.id === "view_invoice") {
            const invoiceId = transaction.paymentForInvoiceId ?? transaction.invoicePaymentMeta?.invoiceId;
            const invoice = creditCardInvoices.find((item) => item.id === invoiceId);
            if (invoice) {
                goToPage("statement", {
                    page: "statement",
                    selectedCardId: invoice.creditCardId,
                    selectedMonth: getMonthKeyFromDateValue(invoice.dueDate),
                });
            }
            return;
        }

        // Despesa da equipe: abre o lado pessoal (fatura do cartão ou lista de despesas).
        if (action.id === "view_in_personal") {
            const invoice = transaction.paymentMethod === "credit_card" ? creditCardInvoices.find((item) => item.id === transaction.invoiceId) : undefined;
            if (invoice) {
                goToPage("statement", { page: "statement", selectedCardId: invoice.creditCardId, selectedMonth: getMonthKeyFromDateValue(invoice.dueDate), highlightTransactionId: transaction.id });
                return;
            }
            goToPage("transactions", { page: "transactions", tab: "spending", selectedMonth: getMonthKeyFromDateValue(transaction.date), targetTransactionId: transaction.id });
            return;
        }

        if (action.id === "view_in_team") {
            // Pagamento/recebimento de uma parte abre a entrada da equipe ligada a ele;
            // sem aviso, a própria transação é a entrada da equipe (mesmo id).
            const teamEntry = teamPaymentExpenseOf(transaction.id, transaction.date);
            const target = teamEntry ? { id: teamEntry.transactionId, date: teamEntry.date } : transaction;
            const link = new URL(buildTransactionLink({ id: target.id, date: target.date, type: transaction.type }, true));
            navigate(`${link.pathname}${link.search}`);
            return;
        }

        if (action.id === "view_expenses") {
            goToPage("transactions", {
                page: "transactions",
                tab: "spending",
                selectedMonth: getMonthKeyFromDateValue(transaction.date),
                targetTransactionId: transaction.id,
            });
            return;
        }

        if (action.id === "duplicate") {
            if (transaction.paymentMethod === "credit_card") {
                openModal(<AddCardSpending prefill={{ initialCreditCardId: transaction.creditCardId ?? undefined, initialValues: transaction }} />);
                return;
            }
            if (transaction.type === "transfer") {
                openModal(<AddTransferModal prefill={buildDuplicateTransferPrefill(transaction)} />);
                return;
            }
            openModal(<AddTransactionModal type={transaction.type} prefill={buildDuplicateTransactionPrefill(transaction)} />);
            return;
        }

        if (action.id === "share") {
            const card = transaction.creditCardId ? creditCards.find((item) => item.id === transaction.creditCardId) : undefined;
            openModal(<ShareTransactionModal transaction={transaction} sourceLabel={card?.name ?? resolveTransactionWallet(wallets, transaction.inWallet).name} />);
            return;
        }

        if (action.id === "post_card") {
            openModal(<ConfirmActionModal title="Confirmar cobrança?" description="O valor passará a compor a fatura e o limite utilizado do cartão." confirmLabel="Confirmar cobrança" tone="success" onConfirm={() => updateTransaction({ transaction, draft: { commitment: "posted" }, scope: "single" })} />);
            return;
        }

        if (action.id === "post_card_today") {
            openModal(<ConfirmActionModal title="Confirmar cobrança hoje?" description="A data passa a ser hoje e o valor passará a compor a fatura e o limite utilizado do cartão." confirmLabel="Confirmar cobrança" tone="success" onConfirm={() => updateTransaction({ transaction, draft: { commitment: "posted", date: getLocalTodayDate() }, scope: "single" })} />);
            return;
        }

        if (action.id === "pay_today") {
            openModal(
                <ConfirmActionModal
                    title={`${action.label}?`}
                    description={getStatusDescription(transaction, action)}
                    confirmLabel={action.label}
                    tone="success"
                    onConfirm={() => markTransactionAsPaid(transaction)}
                />,
            );
            return;
        }

        if ((action.id === "toggle_status" || action.id === "ignore") && action.nextStatus) {
            openModal(
                <ConfirmActionModal
                    title={`${action.label}?`}
                    description={getStatusDescription(transaction, action)}
                    confirmLabel={action.label}
                    tone="success"
                    onConfirm={() => setTransactionStatus(transaction, action.nextStatus!)}
                />,
            );
            return;
        }

        if (action.id === "delete_single" || action.id === "delete_this_and_next" || action.id === "delete_all") {
            const deleteImpactPreview = buildDeleteTransactionImpactPreview({
                transaction,
                scope: action.scope,
                storedTransactions: deleteImpactData.storedTransactions,
                transactionGroups: deleteImpactData.transactionGroups,
                wallets: deleteImpactData.wallets,
            });
            openModal(
                <ConfirmActionModal
                    title={getDeleteTitle(action)}
                    description={getDeleteDescription(transaction, action, deleteImpactData.transactionGroups.some((group) => group.id === transaction.groupId && group.transactionMode === "installment"))}
                    consequences={deleteImpactPreview.consequences}
                    confirmLabel={action.label}
                    tone="danger"
                    onConfirm={() => deleteTransactionWithScope(transaction, action.scope)}
                />,
            );
        }
    };
}
