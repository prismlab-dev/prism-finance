import { ArrowUpRight, Check, FileText, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import type { TeamShareClaim } from "../../../context/teamTypes";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { HoverTooltip } from "../../common/HoverTooltip";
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
 * Aviso de pagamento visto por quem criou a despesa: um painel ao lado do modal
 * da despesa (abaixo da lista no mobile), sem fechar o formulário.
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
            <div className="rounded-xl border border-white/[0.09] border-t-amber-300/40 bg-surface px-5 pb-4 pt-4 shadow-[0_26px_70px_-38px_rgba(0,0,0,0.95)]">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <BeneficiaryAvatar beneficiary={{ name, avatarImage: photoUrl, avatarColor: "#374151" }} className="h-9 w-9 shrink-0 rounded-full border border-white/[0.12]" />
                        <p className="min-w-0 text-sm text-white/55">
                            <span className="font-semibold text-white">{firstName}</span> avisou que pagou
                            <span className="block text-xs text-white/40">em {formatTransactionDate(claim.createdAt.slice(0, 10), "dd/MM/yyyy")}</span>
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/50 hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
                        <X size={16} />
                    </button>
                </div>


                {claim.note ? (
                    // Balão de conversa: o texto é do membro, não do app.
                    <figure className="mt-4">
                        <figcaption className="mb-1 ml-1 text-xs text-white/45">Mensagem de {firstName}</figcaption>
                        <blockquote className="whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white/[0.07] px-3.5 py-2.5 text-sm leading-6 text-white/85">{claim.note}</blockquote>
                    </figure>
                ) : (
                    <p className="mt-3 text-sm text-white/40">{firstName} não deixou mensagem.</p>
                )}

                {claim.attachmentPath ? (
                    <ProofAttachment path={claim.attachmentPath} name={claim.attachmentName ?? "Comprovante"} onError={() => setError("Não foi possível abrir o comprovante.")} />
                ) : null}

                {error ? <p role="alert" className="mt-3 text-xs text-red-200">{error}</p> : null}

                <div className="mt-4 flex gap-2">
                    {onReject ? (
                        <HoverTooltip focusable={false} content="Recusar aviso" className="inline-flex">
                            <button
                                type="button"
                                onClick={onReject}
                                aria-label={`Recusar aviso de ${firstName}`}
                                className="inline-flex h-10 w-12 items-center justify-center rounded-xl border border-white/[0.12] text-white/70 transition-[color,background-color,border-color,transform] hover:border-red-300/35 hover:bg-red-500/10 hover:text-red-100 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300/40"
                            >
                                <X size={17} strokeWidth={2.5} />
                            </button>
                        </HoverTooltip>
                    ) : null}
                    {onConfirm ? (
                        <HoverTooltip focusable={false} content="Confirmar que recebi" className="inline-flex flex-1">
                            <button
                                type="button"
                                onClick={onConfirm}
                                aria-label={`Confirmar que recebi ${formatReportCurrency(amount)} de ${firstName}`}
                                className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-emerald-400 text-emerald-950 transition-[background-color,transform] hover:bg-emerald-300 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                            >
                                <Check size={18} strokeWidth={3} />
                            </button>
                        </HoverTooltip>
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
                className="group relative mt-4 block h-36 w-full overflow-hidden rounded-xl bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
                {previewUrl ? <img src={previewUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : null}
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-6 text-xs text-white/85">
                    <span className="min-w-0 flex-1 truncate text-left">{name}</span>
                    <ArrowUpRight size={14} className="shrink-0 opacity-70 group-hover:opacity-100" />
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
