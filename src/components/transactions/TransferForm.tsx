import { useState } from "react";
import { type Transaction, useFinanceSession } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { useTeam } from "../../context/team/TeamContext";
import { ModalPanel } from "../modal/ModalChrome";
import type { SaveMode } from "../modal/RegistryModal";
import { TeamExpenseFormModal } from "../pages/team/TeamExpenseFormModal";
import { Alert } from "../ui/Alert";
import { useSaveAndContinue } from "./SaveAndContinue";
import { handleSheetKeyDown } from "./TransactionSheet";
import { SummaryPanel, SummarySaveButtons } from "./TransactionSummaryPanel";
import { TransferFields } from "./TransferFields";
import { TransferImpact } from "./TransferImpact";
import { endpointMemberId, isTeamEndpoint, TEAM_ENDPOINT } from "./teamTransfer";
import { useTeamTransfer } from "./useTeamTransfer";
import { useTransactionDetails } from "./useTransactionDetails";
import { type TransferFormPrefill, useTransferForm } from "./useTransferForm";

interface TransferFormProps {
    prefill?: TransferFormPrefill;
    transaction?: Transaction | null;
}

export function TransferForm(props: TransferFormProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return <TransferFormBody key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />;
}

function TransferFormBody({ prefill, transaction, justSaved, onSavedAndContinue }: TransferFormProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const { closeModal, openModal } = useModal();
    const { team } = useTeam();
    const saveRepayment = useTeamTransfer();
    const { user } = useFinanceSession();
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    // Preenchido quando a transferência já foi gravada e só falta reenviar anotação e anexos.
    const [transactionSaved, setTransactionSaved] = useState<SaveMode | null>(null);
    const form = useTransferForm({ prefill, transaction });
    const details = useTransactionDetails({ transactionId: form.transactionId, userId: user?.uid, loadExisting: form.isEditing });
    const fromTeam = Boolean(team) && form.sourceWalletId === TEAM_ENDPOINT;

    const submitTeam = async () => {
        if (!team) return false;
        const source = form.sourceWalletId;
        const destination = form.destinationWalletId ?? "";
        const paying = isTeamEndpoint(destination);
        const walletId = paying ? source : destination;
        const memberId = endpointMemberId(paying ? destination : source);
        const member = team.members.find((item) => item.uid === memberId);
        if (!member || !walletId || form.amountValue <= 0) {
            setSubmitError("Informe o valor, a carteira e o membro.");
            return false;
        }
        const firstName = member.displayName.split(" ")[0];
        await saveRepayment({
            team,
            memberId,
            direction: paying ? "pay" : "receive",
            amount: form.amountValue,
            walletId,
            date: form.date,
            status: form.status === "pending" ? "pending" : "paid",
            title: form.description.trim() || (paying ? `Repasse para ${firstName}` : `Reembolso de ${firstName}`),
            tagIds: form.selectedTagIds,
            transactionId: form.transactionId,
        });
        return true;
    };

    const runSubmit = async (mode: SaveMode) => {
        if (submitting) return;
        setSubmitting(true);
        setSubmitError("");

        // Dinheiro que entrou pela equipe precisa da divisão: segue no formulário dela.
        if (team && fromTeam) {
            if (!form.destinationWalletId) {
                setSubmitError("Selecione a carteira em que o dinheiro entrou.");
                setSubmitting(false);
                return;
            }
            openModal(<TeamExpenseFormModal team={team} kind="income" onSaved={() => undefined} prefill={{ amount: form.amountValue, date: form.date, walletId: form.destinationWalletId, title: form.description }} />);
            return;
        }

        const completion = transactionSaved ?? mode;
        try {
            if (!transactionSaved) {
                const success = isTeamEndpoint(form.sourceWalletId) || isTeamEndpoint(form.destinationWalletId) ? await submitTeam() : await form.submit();
                if (!success) {
                    setSubmitting(false);
                    return;
                }
            }

            try {
                await details.commit();
            } catch (detailsError) {
                console.error("Failed to save transfer details:", detailsError);
                setTransactionSaved(completion);
                setSubmitError("A transferência foi salva, mas a anotação ou os anexos não. Tente novamente para concluir os detalhes.");
                setSubmitting(false);
                return;
            }

            if (completion === "continue") onSavedAndContinue();
            else closeModal();
        } catch (error) {
            console.error("Failed to submit transfer form:", error);
            setSubmitError("Não foi possível salvar a transferência agora.");
            setSubmitting(false);
        }
    };

    const canContinue = !form.isEditing && !fromTeam;
    const error = submitError || form.errorMessage;

    return (
        <ModalPanel className="max-h-full p-0! sm:flex-row">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="shrink-0 px-5 pt-5">
                    <h2 className="text-xs uppercase tracking-[0.08em] text-white/40">{form.isEditing ? "Editando transferência" : "Nova transferência"}</h2>
                </header>
                <div className="elegant-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto px-5 pb-5" onKeyDown={(event) => handleSheetKeyDown(event, { submit: () => void runSubmit("close"), saveAndContinue: canContinue && !transactionSaved ? () => void runSubmit("continue") : undefined })}>
                    {error ? <Alert tone="error" className="mb-3">{error}</Alert> : null}
                    <TransferFields form={form} details={details} disabled={submitting || Boolean(transactionSaved)} detailsDisabled={submitting} invalid={Boolean(error) && !transactionSaved} saved={Boolean(transactionSaved)} submitting={submitting} />
                </div>
            </div>

            <SummaryPanel
                onClose={closeModal}
                closeDisabled={submitting}
                actions={
                    <SummarySaveButtons
                        submitting={submitting}
                        justSaved={justSaved}
                        submitLabel={transactionSaved ? "Salvar detalhes" : fromTeam ? "Dividir com a equipe" : "Salvar"}
                        onSubmit={() => void runSubmit("close")}
                        onContinue={canContinue ? () => void runSubmit("continue") : undefined}
                        continueDisabled={Boolean(transactionSaved)}
                    />
                }
            >
                <TransferImpact wallets={form.sourceWallets} sourceId={form.sourceWalletId} destinationId={form.destinationWalletId} amount={form.amountValue} status={form.status} isEditing={form.isEditing} saved={Boolean(transactionSaved)} />
            </SummaryPanel>
        </ModalPanel>
    );
}
