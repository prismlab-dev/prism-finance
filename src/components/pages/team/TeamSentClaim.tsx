import type { TeamShareClaim } from "../../../context/teamTypes";
import { openTeamShareProof } from "../../../supabase/team";
import { formatTransactionDate } from "../../transactions/transactionView";
import { Alert } from "../../ui/Alert";
import { ProofPaper } from "./TeamShareProofField";

/** Aviso já enviado: o que foi mandado, esperando a confirmação. */
export function TeamSentClaim({ claim, firstName, onError }: { claim: TeamShareClaim; firstName: string; onError: () => void }) {
    return (
        <>
            <Alert tone="warning" role="status" className="shrink-0">
                Esperando {firstName} confirmar. Avisado em {formatTransactionDate(claim.createdAt.slice(0, 10), "dd/MM/yyyy")}.
            </Alert>
            <div className="flex shrink-0 flex-col items-end gap-2">
                {claim.attachmentPath ? (
                    <button
                        type="button"
                        onClick={() => void openTeamShareProof(claim.attachmentPath ?? "").catch(onError)}
                        className="flex w-full max-w-85 items-center gap-2.5 rounded-xl border border-white/[0.09] px-3 py-2.5 text-left text-[13px] transition-colors hover:border-white/20"
                    >
                        <ProofPaper className="h-11 w-9 gap-[5px] rounded px-[7px] py-2.5" />
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate">{claim.attachmentName ?? "Comprovante"}</span>
                            <span className="block text-xs text-white/40">Abrir comprovante</span>
                        </span>
                    </button>
                ) : null}
                {claim.note ? <p className="max-w-85 whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-white/[0.07] px-3.5 py-2.5 text-sm leading-6">{claim.note}</p> : null}
            </div>
        </>
    );
}
