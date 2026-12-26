import { X } from "lucide-react";
import { useState } from "react";
import { useModal } from "../../../context/ModalContext";
import { useTeamBeneficiaryId } from "../../../context/team/TeamContext";
import { fetchTeamExpenses } from "../../../context/team/teamExpensesCache";
import { getLocalTodayDate } from "../../../lib/localDate";
import { AddTransactionModal } from "../../modal/AddTransaction";
import type { TeamExpenseEntry, TeamShareClaim, TeamSummary } from "../../../context/teamTypes";
import { cancelTeamShareClaim, createTeamShareClaim, linkTeamShareClaimPayment } from "../../../supabase/team";
import { ModalStructure } from "../../modal/ModalStructure";
import { Alert } from "../../ui/Alert";
import { Button } from "../../ui/Button";
import { IconButton } from "../../ui/IconButton";
import { TeamSentClaim } from "./TeamSentClaim";
import { TeamShareClaimSummary } from "./TeamShareClaimSummary";
import { TeamShareProofField } from "./TeamShareProofField";

const MAX_PROOF_BYTES = 10 * 1024 * 1024;

interface TeamShareClaimModalProps {
    team: TeamSummary;
    expense: TeamExpenseEntry;
    memberId: string;
    amount: number;
    claim: TeamShareClaim | undefined;
    payerName: string;
    onSaved: () => void;
}

/** Quem deve a parte avisa que mandou; quem criou a despesa confirma depois. */
export function TeamShareClaimModal({ team, expense, memberId, amount, claim, payerName, onSaved }: TeamShareClaimModalProps) {
    const { closeModal, openModal } = useModal();
    const teamBeneficiaryId = useTeamBeneficiaryId();
    const [note, setNote] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const firstName = payerName.split(" ")[0];

    const run = async (action: () => Promise<void>, fallback: string, after: () => void = closeModal) => {
        setSubmitting(true);
        setError(null);
        try {
            await action();
            onSaved();
            after();
        } catch (actionError) {
            setError(actionError instanceof Error && actionError.message ? actionError.message : fallback);
            setSubmitting(false);
        }
    };

    const pickFile = (picked: File | undefined) => {
        if (!picked) return;
        if (picked.size > MAX_PROOF_BYTES) return setError(`O arquivo “${picked.name}” passa de 10 MB.`);
        if (!picked.type.startsWith("image/") && picked.type !== "application/pdf") return setError("Envie uma foto ou um PDF.");
        setError(null);
        setFile(picked);
    };

    const sending = submitting && !claim;
    const submit = () => void run(
        () => createTeamShareClaim({ teamId: team.id, payerId: expense.payerId, groupId: expense.groupId, memberId, note, file }),
        file ? "Não foi possível enviar o aviso. O arquivo e a mensagem continuam aqui." : "Não foi possível enviar o aviso.",
        // Aviso enviado: abre a despesa pessoal do pagamento para lançar na carteira.
        () => openModal(
            <AddTransactionModal
                type="spending"
                prefill={{
                    initialAmount: amount,
                    initialDescription: expense.title,
                    initialAnnotation: `Pagamento para ${firstName}`,
                    teamExpense: { kind: "repayment", teamId: team.id },
                    initialBeneficiaryId: teamBeneficiaryId ?? undefined,
                    initialDate: getLocalTodayDate(),
                    initialStatus: "paid",
                    // Liga a despesa pessoal ao aviso; a lista pessoal mostra o vínculo com a equipe.
                    onCreated: (transactionId) => void linkTeamShareClaimPayment(team.id, { payerId: expense.payerId, groupId: expense.groupId, memberId }, transactionId)
                        .then(() => fetchTeamExpenses(team.id))
                        .catch((linkError) => console.error("Falha ao ligar a despesa ao aviso:", linkError)),
                }}
            />,
        ),
    );

    return (
        <ModalStructure height="auto" width="480px">
            <div aria-busy={submitting} className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-surface text-left text-white shadow-[0_26px_70px_-38px_rgba(0,0,0,0.95)]">
                <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-4">
                    <h1 className="text-xs uppercase tracking-[0.08em] text-white/40">{claim ? "Comprovante enviado" : "Comprovante de pagamento"}</h1>
                    <IconButton variant="bare" onClick={closeModal} disabled={submitting} aria-label="Fechar modal" title="Fechar" className="-mr-2">
                        <X size={16} />
                    </IconButton>
                </header>

                <div className="elegant-scrollbar flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pb-5 pt-3.5">
                    {error ? <Alert tone="error" className="shrink-0">{error}</Alert> : null}
                    <TeamShareClaimSummary expense={expense} payerName={payerName} teamName={team.name} amount={amount} />

                    {claim ? (
                        <TeamSentClaim claim={claim} firstName={firstName} onError={() => setError("Não foi possível abrir o comprovante.")} />
                    ) : (
                        <>
                            <TeamShareProofField file={file} sending={sending} onPick={pickFile} onRemove={() => setFile(null)} />
                            <label className={`block shrink-0 ${sending ? "opacity-45" : ""}`}>
                                <span className="mb-1.5 block pl-1 text-[11px] uppercase tracking-[0.08em] text-white/40">Mensagem</span>
                                <span className="flex h-12.5 items-center gap-3 overflow-hidden rounded-xl border border-white/[0.09] px-3.5 focus-within:bg-white/[0.04] focus-within:shadow-[inset_2px_0_0_var(--color-accent)]">
                                    <span className="w-24 shrink-0 truncate text-white/50 sm:w-29">Para {firstName}</span>
                                    <input
                                        type="text"
                                        value={note}
                                        onChange={(event) => setNote(event.target.value)}
                                        disabled={submitting}
                                        maxLength={500}
                                        placeholder="Opcional"
                                        className="min-w-0 flex-1 bg-transparent text-white outline-none placeholder:text-white/40"
                                    />
                                </span>
                            </label>
                        </>
                    )}
                </div>

                <footer className="flex shrink-0 flex-col gap-2 border-t border-white/[0.09] px-5 pb-5 pt-3 sm:flex-row sm:items-center sm:justify-end sm:pb-3">
                    {claim ? (
                        <div className="flex w-full items-center justify-between gap-2">
                            <Button
                                variant="ghost"
                                disabled={submitting}
                                onClick={() => void run(() => cancelTeamShareClaim(team.id, claim), "Não foi possível cancelar o aviso.")}
                                className="h-10 text-red-300/80! hover:bg-red-500/[0.12]! hover:text-red-300!"
                            >
                                {submitting ? "Cancelando..." : "Cancelar aviso"}
                            </Button>
                            <Button variant="secondary" onClick={closeModal} disabled={submitting} className="h-10 min-w-20">
                                Fechar
                            </Button>
                        </div>
                    ) : (
                        <>
                            <p role="status" className={`mb-1 text-center text-xs leading-snug sm:mb-0 sm:mr-auto sm:max-w-52 sm:text-left ${sending ? "text-white/60" : "text-white/40"}`}>
                                {sending ? (file ? "Enviando o comprovante…" : "Enviando o aviso…") : "Depois do aviso, você lança essa despesa na sua carteira."}
                            </p>
                            <Button variant="ghost" onClick={closeModal} disabled={submitting} className="order-last h-11 px-4 sm:order-none sm:h-10">
                                Cancelar
                            </Button>
                            <Button variant="primary" onClick={submit} disabled={submitting} className="h-11 px-4 sm:h-10">
                                {sending ? "Enviando..." : "Avisar que paguei"}
                            </Button>
                        </>
                    )}
                </footer>
            </div>
        </ModalStructure>
    );
}
