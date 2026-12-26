import type { Transaction } from "../../context/FinanceContext";
import { CardSpendingForm } from "../transactions/CardSpendingForm";
import { TransferForm } from "../transactions/TransferForm";
import { TransactionForm } from "../transactions/TransactionForm";
import { ModalStructure } from "./ModalStructure";

interface EditTransactionProps {
    transaction: Transaction;
    /** Edita todas as parcelas do parcelamento; sem isso, só a parcela aberta. */
    seriesEdit?: boolean;
}

export function EditTransaction({ transaction, seriesEdit = false }: EditTransactionProps) {
    const isTransfer = transaction.type === "transfer";
    const isCreditCardSpending = transaction.type === "spending" && transaction.paymentMethod === "credit_card";
    const isInvoicePayment = transaction.systemKind === "invoice_payment";

    return (
        <ModalStructure width={isTransfer ? "920px" : "1040px"} height="auto">
            {isTransfer ? (
                <TransferForm transaction={transaction} />
            ) : isCreditCardSpending ? (
                <CardSpendingForm transaction={transaction} seriesEdit={seriesEdit} />
            ) : (
                <TransactionForm transaction={transaction} seriesEdit={seriesEdit} mode={isInvoicePayment ? "invoice_payment_edit" : "default"} />
            )}
        </ModalStructure>
    );
}
