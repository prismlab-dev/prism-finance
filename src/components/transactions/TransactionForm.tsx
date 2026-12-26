import { DELETE_ALL_INSTALLMENTS_ACTION } from "./transactionContextActions";
import { useTransactionContextActionHandler } from "./useTransactionContextActionHandler";
import { useState } from "react";
import { CircleX, Copy, SquareSlash, Trash2 } from "lucide-react";
import { type Transaction, type TransactionType, useFinanceSession } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { extractCurrencyDigits, parseCurrencyDigitsToNumber } from "../../lib/currencyMask";
import { addMonthsToLocalDate, getLocalTodayDate } from "../../lib/localDate";
import { useInstallmentPlan } from "./useInstallmentPlan";
import { TransactionFormFields } from "./TransactionFormFields";
import { TransactionHeader } from "./TransactionFormParts";
import { TransactionTypeSwitch, handleSheetKeyDown, sheetSaveHint, type TransactionSheetKind } from "./TransactionSheet";
import { useSaveAndContinue } from "./SaveAndContinue";
import { InstallmentPreviewPanel } from "./InstallmentPreviewPanel";
import { SummaryPanel, SummarySaveButtons, WalletImpact } from "./TransactionSummaryPanel";
import { getTransactionSubmitErrorMessage } from "./transactionSubmitError";
import { useTransactionDetails } from "./useTransactionDetails";
import { useTransactionForm, type TransactionFormPrefill } from "./useTransactionForm";
import { ModalFooterAction } from "../modal/ModalChrome";
import { ModalPanel } from "../modal/ModalChrome";
import { Alert } from "../ui/Alert";
export type { TransactionFormPrefill } from "./useTransactionForm";

interface TransactionFormProps {
    type?: TransactionType;
    transaction?: Transaction | null;
    mode?: "default" | "invoice_payment_edit";
    prefill?: TransactionFormPrefill;
    /** Troca o tipo no seletor do topo (só na criação, sem dados pré-preenchidos). */
    onTypeChange?: (kind: TransactionSheetKind) => void;
    seriesEdit?: boolean;
    /**
     * Roda depois que a transação foi salva. Se falhar, o formulário fica aberto e
     * salvar de novo só repete este passo (a transação não é criada duas vezes).
     */
    onSaved?: () => Promise<void>;
}

type SuccessfulCompletion = "close" | "continue";

export function TransactionForm(props: TransactionFormProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return <TransactionFormBody key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />;
}

function TransactionFormBody({
    type,
    transaction,
    mode = "default",
    prefill,
    onTypeChange,
    seriesEdit,
    onSaved,
    justSaved,
    onSavedAndContinue,
}: TransactionFormProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const { closeModal } = useModal();
    const handleContextAction = useTransactionContextActionHandler();
    const { user } = useFinanceSession();
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [pendingDetailsCompletion, setPendingDetailsCompletion] = useState<SuccessfulCompletion | null>(null);
    const form = useTransactionForm({ type, transaction, mode, prefill, seriesEdit });
    const details = useTransactionDetails({ transactionId: form.transactionId, userId: user?.uid, loadExisting: form.isEditing, initialAnnotation: prefill?.initialAnnotation });

    const installmentPlan = useInstallmentPlan({
        enabled: form.transactionMode === "installment" && (!form.isInstallmentEdit || Boolean(form.series)),
        amount: parseCurrencyDigitsToNumber(extractCurrencyDigits(form.amountInput)),
        countInput: form.series?.countInput ?? form.installmentCountInput,
        ignoredCount: form.series?.ignoredCount,
        lockedIndexes: form.series?.lockedIndexes,
        // The date field is the opened installment's; the preview starts at the first one.
        startDate: addMonthsToLocalDate(form.date || getLocalTodayDate(), -(form.series?.selectedIndex ?? 0)),
        showDay: true,
        disabled: submitting || Boolean(pendingDetailsCompletion),
        overrides: form.installmentOverrides,
        setOverrides: form.setInstallmentOverrides,
        setTotalAmount: form.setTotalAmount,
    });

    const finishSuccessfulAction = (completion: SuccessfulCompletion) => {
        setPendingDetailsCompletion(null);
        if (completion === "continue") {
            onSavedAndContinue();
            return;
        }
        closeModal();
    };

    const runAction = async (action: () => Promise<boolean>, completion: SuccessfulCompletion, persistDetails = false) => {
        if (submitting) return;

        setSubmitting(true);
        setSubmitError("");
        const resolvedCompletion = pendingDetailsCompletion ?? completion;

        try {
            if (!pendingDetailsCompletion) {
                const success = await action();
                if (!success) {
                    setSubmitting(false);
                    return;
                }
                if (!form.isEditing) prefill?.onCreated?.(form.transactionId);
            }

            if (persistDetails) {
                try {
                    await details.commit();
                } catch (detailsError) {
                    console.error("Failed to save transaction details:", detailsError);
                    setPendingDetailsCompletion(resolvedCompletion);
                    setSubmitError("A transação foi salva, mas a anotação ou os anexos não. Tente salvar novamente para concluir os detalhes.");
                    setSubmitting(false);
                    return;
                }
            }

            if (onSaved) {
                try {
                    await onSaved();
                } catch (savedError) {
                    console.error("Failed to finish after saving the transaction:", savedError);
                    setPendingDetailsCompletion(resolvedCompletion);
                    setSubmitError(`A transação foi salva, mas não deu para concluir: ${savedError instanceof Error ? savedError.message : "tente salvar novamente"}.`);
                    setSubmitting(false);
                    return;
                }
            }

            finishSuccessfulAction(resolvedCompletion);
        } catch (error) {
            console.error("Failed to submit transaction form:", error);
            setSubmitError(getTransactionSubmitErrorMessage(error));
            setSubmitting(false);
        }
    };

    const busy = submitting || Boolean(pendingDetailsCompletion);
    const amount = parseCurrencyDigitsToNumber(extractCurrencyDigits(form.amountInput));
    const showsWallet = !form.isTransfer && !form.isInvoicePaymentEdit;
    // Só a criação de um lançamento único e pago mexe no saldo agora; na edição o saldo já conta a transação.
    const walletDelta = !form.isEditing && form.transactionMode === "single" && form.status === "paid" ? (form.resolvedType === "income" ? amount : -amount) : 0;
    const walletNote = form.isEditing ? "saldo atual, já com esta transação" : form.status !== "paid" && form.transactionMode === "single" ? "pendente: o saldo muda quando for pago" : undefined;
    const editActions = form.isEditing && !form.isInvoicePaymentEdit;

    return (
        <ModalPanel className="max-h-full p-0! sm:flex-row">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="flex shrink-0 items-center justify-between gap-3 px-5 pt-4">
                    <TransactionTypeSwitch value={form.resolvedType === "income" ? "income" : "spending"} onChange={form.isEditing ? undefined : onTypeChange} disabled={submitting} />
                    {form.isEditing ? <TransactionHeader type={form.resolvedType} isEditing={form.isEditing} isSeriesTransaction={form.isSeriesTransaction} isInvoicePaymentEdit={form.isInvoicePaymentEdit} label={form.installmentLabel ?? undefined} /> : null}
                </header>

                <div className={`elegant-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto px-5 ${editActions ? "pb-1" : "pb-5"}`} onKeyDown={(event) => handleSheetKeyDown(event, { submit: () => void runAction(form.submit, "close", true), saveAndContinue: form.isEditing || pendingDetailsCompletion ? undefined : () => void runAction(form.saveAndContinue, "continue", true) })}>
                    {submitError ? <Alert tone="error" className="mb-3">{submitError}</Alert> : null}
                    <TransactionFormFields form={form} transaction={transaction} details={details} disabled={busy} detailsDisabled={submitting} />
                </div>

                {editActions ? (
                    <footer className="mt-4 flex shrink-0 flex-wrap gap-1 border-t border-white/[0.08] px-5 py-3.5">
                        {!(form.isInstallmentEdit && form.editScope === "this_and_next") && (
                            <ModalFooterAction
                                onClick={() => (transaction && form.isInstallmentEdit && form.editScope === "all" ? handleContextAction(transaction, DELETE_ALL_INSTALLMENTS_ACTION) : void runAction(form.remove, "close"))}
                                disabled={busy}
                            >
                                <Trash2 size={15} /> {form.isInstallmentEdit && form.editScope === "all" ? "Excluir todas" : "Excluir"}
                            </ModalFooterAction>
                        )}
                        {!form.isSeriesEdit ? (
                            <>
                                <ModalFooterAction onClick={() => void runAction(form.duplicate, "close")} disabled={busy}><Copy size={15} /> Duplicar</ModalFooterAction>
                                <ModalFooterAction onClick={() => void runAction(form.ignore, "close", true)} disabled={busy}><SquareSlash size={15} /> Ignorar</ModalFooterAction>
                                <ModalFooterAction onClick={() => void runAction(form.cancelTransaction, "close", true)} disabled={busy}><CircleX size={15} /> Cancelar</ModalFooterAction>
                            </>
                        ) : null}
                    </footer>
                ) : null}
            </div>

            <SummaryPanel
                onClose={closeModal}
                closeDisabled={submitting}
                actions={
                    <SummarySaveButtons
                        submitting={submitting}
                        justSaved={justSaved}
                        submitLabel={pendingDetailsCompletion ? "Salvar detalhes" : "Salvar"}
                        onSubmit={() => void runAction(form.submit, "close", true)}
                        onContinue={form.isEditing ? undefined : () => void runAction(form.saveAndContinue, "continue", true)}
                        continueDisabled={Boolean(pendingDetailsCompletion)}
                        hint={form.isEditing ? undefined : sheetSaveHint({ mode: form.transactionMode, installmentCount: form.series?.countInput ?? form.installmentCountInput, recurrenceCount: form.recurrenceCountInput })}
                    />
                }
            >
                {showsWallet ? <WalletImpact wallet={form.wallets.find((wallet) => wallet.id === form.walletId)} delta={walletDelta} note={walletNote} /> : null}
                {installmentPlan ? <InstallmentPreviewPanel plan={installmentPlan} className="min-h-40" /> : null}
            </SummaryPanel>
        </ModalPanel>
    );
}
