import { Clock3, FileText, ImageUp, MessageCircle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useModal } from "../../../context/ModalContext";
import { useTeamBeneficiaryId } from "../../../context/team/TeamContext";
import { fetchTeamExpenses } from "../../../context/team/teamExpensesCache";
import { getLocalTodayDate } from "../../../lib/localDate";
import { AddTransactionModal } from "../../modal/AddTransaction";
import type { TeamExpenseEntry, TeamShareClaim, TeamSummary } from "../../../context/teamTypes";
import { cancelTeamShareClaim, createTeamShareClaim, linkTeamShareClaimPayment, openTeamShareProof } from "../../../supabase/team";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";
import { ModalStructure } from "../../modal/ModalStructure";
import { FormActionButtons } from "../../transactions/SaveAndContinue";
import { TransactionFieldIcon } from "../../transactions/TransactionFieldIcon";
import { FIELD_EMBEDDED_INPUT_CLASS, FIELD_ICON_CONTROL_CLASS } from "../../transactions/transactionForm.constants";
import { formatTransactionDate } from "../../transactions/transactionView";
import { formatReportCurrency } from "../planning/planningReportFormatting";

const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const ACCEPTED_PROOF = "image/*,application/pdf";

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

    return (
        <ModalStructure height="auto" width="480px">
            <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-xl border border-white/[0.09] bg-surface p-4 text-left text-white shadow-[0_26px_70px_-38px_rgba(0,0,0,0.95)]">
                <header className="flex shrink-0 items-center justify-between gap-3">
                    <h1 className="ml-1 text-sm uppercase opacity-50">{claim ? "Comprovante enviado" : "Comprovante de pagamento"}</h1>
                    <button type="button" onClick={closeModal} disabled={submitting} className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.03] text-white/70 transition-colors hover:border-white/[0.22] hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-55" aria-label="Fechar modal" title="Fechar">
                        <X size={15} />
                    </button>
                </header>

                {error ? <p role="alert" className="mt-3 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-sm text-red-100">{error}</p> : null}

                <div className="elegant-scrollbar mt-4 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
                    {/* Para quem vai e quanto: a mesma linha nos dois estados. */}
                    <div className="flex items-center gap-3">
                        <ExpenseCategoryIcon category={expense.category} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-white">{expense.title || "Sem descrição"}</p>
                            <p className="mt-0.5 text-xs text-white/45">para {firstName}</p>
                        </div>
                        <p className="shrink-0 text-2xl font-semibold tracking-tight tabular-nums">{formatReportCurrency(amount)}</p>
                    </div>

                    {claim ? (
                        <SentClaim claim={claim} firstName={firstName} onError={() => setError("Não foi possível abrir o comprovante.")} />
                    ) : (
                        <>
                            <ProofDrop file={file} disabled={submitting} onPick={pickFile} onRemove={() => setFile(null)} />
                            <label className={`${FIELD_ICON_CONTROL_CLASS} flex items-center gap-2`}>
                                <TransactionFieldIcon icon={MessageCircle} className="text-white/40" />
                                <input
                                    type="text"
                                    aria-label="Mensagem"
                                    value={note}
                                    onChange={(event) => setNote(event.target.value)}
                                    disabled={submitting}
                                    maxLength={500}
                                    placeholder={`Mensagem para ${firstName} (opcional)`}
                                    className={FIELD_EMBEDDED_INPUT_CLASS}
                                />
                            </label>
                        </>
                    )}
                </div>

                <footer className="mt-4 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4">
                    {claim ? (
                        <>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void run(() => cancelTeamShareClaim(team.id, claim), "Não foi possível cancelar o aviso.")}
                                className="h-10 rounded-xl px-3 text-sm font-medium text-red-200/80 transition-colors hover:bg-red-500/10 hover:text-red-100 disabled:opacity-50"
                            >
                                {submitting ? "Cancelando..." : "Cancelar aviso"}
                            </button>
                            <button type="button" onClick={closeModal} disabled={submitting} className="h-10 min-w-28 rounded-xl border border-white/[0.16] px-4 text-sm font-semibold text-white/80 transition-colors hover:bg-white/[0.05] hover:text-white disabled:opacity-60">
                                Fechar
                            </button>
                        </>
                    ) : (
                        <div className="ml-auto w-full sm:w-auto">
                            <FormActionButtons
                                submitting={submitting}
                                justSaved={false}
                                submitLabel="Avisar que paguei"
                                onCancel={closeModal}
                                onSubmit={() => void run(
                                    () => createTeamShareClaim({ teamId: team.id, payerId: expense.payerId, groupId: expense.groupId, memberId, note, file }),
                                    "Não foi possível enviar o aviso.",
                                    // Aviso enviado: abre a despesa pessoal do pagamento para lançar na carteira.
                                    () => openModal(
                                        <AddTransactionModal
                                            type="spending"
                                            prefill={{
                                                initialAmount: amount,
                                                initialDescription: expense.title,
                                                initialAnnotation: `Pagamento para ${firstName}`,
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
                                )}
                            />
                        </div>
                    )}
                </footer>
            </div>
        </ModalStructure>
    );
}

/** Área principal do modal: soltar ou escolher a foto/PDF do comprovante. */
function ProofDrop({ file, disabled, onPick, onRemove }: { file: File | null; disabled: boolean; onPick: (file: File | undefined) => void; onRemove: () => void }) {
    const [dragging, setDragging] = useState(false);
    const previewUrl = useMemo(() => (file?.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

    if (file) {
        return (
            <div className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-black/25">
                {previewUrl ? (
                    <img src={previewUrl} alt={`Prévia de ${file.name}`} className="h-44 w-full object-cover" />
                ) : (
                    <div className="flex h-24 items-center justify-center">
                        <FileText size={30} className="text-white/45" />
                    </div>
                )}
                <div className="flex items-center gap-2 border-t border-white/[0.06] px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-sm text-white/80">{file.name}</span>
                    <button type="button" onClick={onRemove} disabled={disabled} aria-label={`Remover ${file.name}`} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition-colors hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50">
                        <X size={15} />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <label
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); onPick(event.dataTransfer.files[0]); }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center transition-colors focus-within:ring-2 focus-within:ring-white/30 ${dragging ? "border-white/45 bg-white/[0.06]" : "border-white/[0.18] bg-white/[0.025] hover:border-white/30 hover:bg-white/[0.045]"} ${disabled ? "pointer-events-none opacity-45" : ""}`}
        >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.07] text-white/80">
                <ImageUp size={20} />
            </span>
            <span className="text-sm font-medium text-white">Anexar comprovante</span>
            <span className="text-xs text-white/40">Solte aqui ou escolha uma foto ou PDF de até 10 MB</span>
            <input type="file" accept={ACCEPTED_PROOF} className="sr-only" disabled={disabled} onChange={(event) => { onPick(event.target.files?.[0]); event.target.value = ""; }} />
        </label>
    );
}

/** Aviso já enviado: o que foi mandado, esperando a confirmação. */
function SentClaim({ claim, firstName, onError }: { claim: TeamShareClaim; firstName: string; onError: () => void }) {
    return (
        <div className="flex flex-col gap-3">
            <p className="flex items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2.5 text-sm text-amber-100">
                <Clock3 size={15} className="shrink-0 text-amber-300" />
                <span>
                    Esperando {firstName} confirmar
                    <span className="block text-xs text-amber-100/50">Avisado em {formatTransactionDate(claim.createdAt.slice(0, 10), "dd/MM/yyyy")}</span>
                </span>
            </p>
            {claim.attachmentPath ? (
                <button
                    type="button"
                    onClick={() => void openTeamShareProof(claim.attachmentPath ?? "").catch(onError)}
                    className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-black/25 px-3 py-2.5 text-left text-sm text-white/80 transition-colors hover:border-white/[0.22] hover:text-white"
                >
                    <FileText size={15} className="shrink-0 text-white/50" />
                    <span className="min-w-0 flex-1 truncate">{claim.attachmentName ?? "Comprovante"}</span>
                </button>
            ) : null}
            {claim.note ? <p className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white/[0.07] px-3.5 py-2.5 text-sm leading-6 text-white/85">{claim.note}</p> : null}
        </div>
    );
}

/** Ícone da categoria na cor dela, como na tabela da equipe. */
function ExpenseCategoryIcon({ category }: { category: TeamExpenseEntry["category"] }) {
    const color = category?.color ?? "#9CA3AF";
    const Icon = getCategoryIconComponent(category?.icon ?? null, "expense");
    return (
        <span title={category?.name ?? "Sem categoria"} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ color, backgroundColor: `${color}22` }}>
            <Icon size={20} />
        </span>
    );
}
