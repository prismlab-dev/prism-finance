import { ArrowUpRight, FileText } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import type { TeamShareClaim } from "../../../context/teamTypes";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { Button } from "../../ui/Button";
import { openTeamShareProof, teamShareProofUrl } from "../../../supabase/team";
import { formatTransactionDate } from "../../transactions/transactionView";
import { formatReportCurrency } from "../planning/planningReportFormatting";

interface TeamShareClaimReviewProps {
    claim: TeamShareClaim;
    name: string;
    photoUrl: string | null;
    amount: number;
    onClose: () => void;
    onConfirm?: () => void;
    onReject?: () => void;
    className?: string;
}

/**
 * Aviso de pagamento visto por quem criou a despesa: no topo do "Como vai ficar"
 * (abaixo da linha do membro no mobile), sem fechar o formulário.
 */
export function TeamShareClaimReview({ claim, name, photoUrl, amount, onClose, onConfirm, onReject, className = "" }: TeamShareClaimReviewProps) {
    const [error, setError] = useState<string | null>(null);
    const reduceMotion = useReducedMotion();
    const firstName = name.split(" ")[0];

    return (
        <motion.section
            key={`${claim.groupId}-${claim.memberId}`}
            aria-label={`Pagamento de ${firstName}`}
            className={`text-left text-white ${className}`}
            initial={reduceMotion ? false : { opacity: 0, y: -10, rotate: -1.5 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
            <div className="rounded-xl border border-white/[0.08] border-t-amber-300/40 bg-surface p-3.5">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <BeneficiaryAvatar beneficiary={{ name, avatarImage: photoUrl, avatarColor: "#374151" }} className="h-9 w-9 shrink-0 rounded-full border border-white/[0.12]" />
                        <p className="min-w-0 text-sm text-white/55">
                            <span className="font-semibold text-white">{firstName}</span> avisou que pagou
                            <span className="block text-xs text-white/40">em {formatTransactionDate(claim.createdAt.slice(0, 10), "dd/MM/yyyy")}</span>
                        </p>
                    </div>
                    <button type="button" onClick={onClose} className="shrink-0 rounded-md text-xs text-white/55 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
                        Fechar
                    </button>
                </div>


                {claim.note ? (
                    // Balão de conversa: o texto é do membro, não do app.
                    <blockquote aria-label={`Mensagem de ${firstName}`} className="mt-3 whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white/[0.07] px-3 py-2.5 text-[13px] leading-5 text-white/85">{claim.note}</blockquote>
                ) : (
                    <p className="mt-3 text-sm text-white/40">{firstName} não deixou mensagem.</p>
                )}

                {claim.attachmentPath ? (
                    <ProofAttachment path={claim.attachmentPath} name={claim.attachmentName ?? "Comprovante"} onError={() => setError("Não foi possível abrir o comprovante.")} />
                ) : null}

                {error ? <p role="alert" className="mt-3 text-xs text-red-200">{error}</p> : null}

                <div className="mt-3 flex gap-2">
                    {onReject ? (
                        <Button variant="ghost" shape="rounded" onClick={onReject} aria-label={`Recusar aviso de ${firstName}`} className="h-10 border-white/[0.08]! text-red-300!">
                            Recusar
                        </Button>
                    ) : null}
                    {onConfirm ? (
                        <button
                            type="button"
                            onClick={onConfirm}
                            aria-label={`Confirmar que recebi ${formatReportCurrency(amount)} de ${firstName}`}
                            className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-emerald-400 text-xs font-semibold text-emerald-950 transition-[background-color,transform] hover:bg-emerald-300 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200/70"
                        >
                            Confirmar recebimento
                        </button>
                    ) : null}
                </div>
            </div>
        </motion.section>
    );
}

const IMAGE_NAME = /\.(png|jpe?g|webp|gif|heic|avif)$/i;

/** Comprovante: foto aparece em miniatura; PDF e outros viram uma linha com o tipo do arquivo. */
function ProofAttachment({ path, name, onError }: { path: string; name: string; onError: () => void }) {
    const isImage = IMAGE_NAME.test(name);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const extension = name.includes(".") ? name.split(".").pop()?.toUpperCase().slice(0, 4) : null;

    useEffect(() => {
        if (!isImage) return;
        let active = true;
        void teamShareProofUrl(path).then((url) => active && setPreviewUrl(url), () => undefined);
        return () => { active = false; };
    }, [isImage, path]);

    const open = () => void openTeamShareProof(path).catch(onError);

    if (isImage) {
        return (
            <button
                type="button"
                onClick={open}
                aria-label={`Abrir comprovante ${name}`}
                className="group mt-3 block w-full overflow-hidden rounded-lg bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
                <span className="block h-28 overflow-hidden">
                    {previewUrl ? <img src={previewUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : null}
                </span>
                <span className="flex items-center gap-1.5 border-t border-white/[0.08] px-2.5 py-2 text-xs text-white/55 group-hover:text-white">
                    <span className="min-w-0 truncate text-left">{name}</span>
                    <ArrowUpRight size={13} className="shrink-0" />
                </span>
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={open}
            className="group mt-4 flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
            <span className="relative inline-flex h-11 w-9 shrink-0 items-end justify-center rounded-md rounded-tr-xl bg-amber-300/15 pb-1.5 text-[9px] font-semibold text-amber-200">
                {extension ?? <FileText size={14} />}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-white/85 group-hover:text-white">{name}</span>
                <span className="block text-xs text-white/40">Comprovante</span>
            </span>
            <ArrowUpRight size={16} className="shrink-0 text-white/35 transition-colors group-hover:text-white/80" />
        </button>
    );
}
