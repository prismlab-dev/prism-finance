import { Fragment, type ReactNode } from "react";
import type { TeamShareStatus } from "../../../context/team/teamShareStatus";
import type { TeamMember } from "../../../context/teamTypes";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { SheetGroup } from "../../transactions/TransactionSheet";
import { formatTransactionDate } from "../../transactions/transactionView";
import { formatReportCurrency } from "../planning/planningReportFormatting";

interface TeamExpenseSettlementsProps {
    shares: TeamShareStatus[];
    members: TeamMember[];
    /** Confirmação guardada na própria despesa; `isNew` ainda não foi salva. */
    confirmationOf: (memberId: string) => { paidAt?: string; isNew: boolean };
    /** Confirma que recebi a parte deste membro. */
    onConfirm?: (memberId: string) => void;
    /** Desfaz a confirmação; só para partes confirmadas na despesa (acertos antigos não). */
    onRevert?: (memberId: string) => void;
    /** Valor confirmado agora e ainda não salvo; ao salvar vira uma receita para revisar. */
    newlyReceived?: number;
    /** Receita: as partes são repasses meus para os membros, não reembolsos deles para mim. */
    kind?: "expense" | "income";
    /** Abre o aviso de pagamento do membro; `null` fecha. */
    onReview: (memberId: string | null) => void;
    reviewingMemberId: string | null;
    /** Aviso aberto, logo abaixo da linha (só no celular). */
    review?: ReactNode;
}

const COPY = {
    expense: { title: "Reembolsos", done: ["pagou", "pagaram"], paid: "pago", confirm: "Confirmar que recebi", undo: "Desfazer recebimento", next: "uma receita", where: "na sua carteira" },
    income: { title: "Repasses", done: ["recebeu", "receberam"], paid: "repassado", confirm: "Confirmar que repassei", undo: "Desfazer repasse", next: "uma despesa", where: "da sua carteira" },
} as const;

const ACTION_CLASS = "inline-flex h-[34px] w-[94px] shrink-0 items-center justify-center rounded-xl border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-default disabled:opacity-50 sm:w-[170px]";

/** Quanto desta despesa já voltou para quem pagou: uma linha por membro, com a ação dela. */
export function TeamExpenseSettlements({ shares, members, confirmationOf, onConfirm, onRevert, newlyReceived = 0, kind = "expense", onReview, reviewingMemberId, review }: TeamExpenseSettlementsProps) {
    const copy = COPY[kind];
    const paidCount = shares.filter((share) => share.paid).length;

    return (
        <SheetGroup title={`${copy.title} · ${paidCount} de ${shares.length} ${paidCount === 1 ? copy.done[0] : copy.done[1]}`}>
            <ul className="divide-y divide-white/[0.08]">
                {shares.map((share) => {
                    const member = members.find((item) => item.uid === share.memberId);
                    const name = member?.displayName ?? "Ex-membro";
                    const claim = share.paid ? undefined : share.claim;
                    const reviewing = Boolean(claim) && reviewingMemberId === share.memberId;
                    const { paidAt, isNew } = confirmationOf(share.memberId);
                    const paidNote = isNew ? "confirmado agora" : paidAt ? `${copy.paid} em ${formatTransactionDate(paidAt.slice(0, 10), "dd/MM")}` : copy.paid;
                    const note = share.paid ? paidNote : claim ? "avisou que pagou" : "falta";
                    return (
                        <Fragment key={share.memberId}>
                            <li className={`flex min-h-14 items-center gap-2.5 px-3.5 py-2 ${reviewing ? "bg-amber-300/[0.06] shadow-[inset_2px_0_0_var(--color-amber-300)]" : ""}`}>
                                <BeneficiaryAvatar beneficiary={{ name, avatarImage: member?.photoUrl ?? null, avatarColor: "#374151" }} className="h-[30px] w-[30px] shrink-0 rounded-full border border-white/[0.08]" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm text-white">{name.split(" ")[0]}</span>
                                    <span className={`block truncate text-xs ${share.paid ? "text-emerald-400" : claim ? "text-amber-300" : "text-white/40"}`}>{note}</span>
                                </span>
                                <span className={`shrink-0 font-mono text-[13px] ${share.paid && !isNew ? "text-white/40" : "text-white"}`}>{formatReportCurrency(share.amount)}</span>
                                {claim ? (
                                    <button type="button" aria-expanded={reviewing} onClick={() => onReview(reviewing ? null : share.memberId)} className={`${ACTION_CLASS} border-amber-300/35 text-amber-300 hover:bg-amber-300/10`}>
                                        {reviewing ? "Aviso aberto" : "Ver pagamento"}
                                    </button>
                                ) : !share.paid ? (
                                    <button type="button" disabled={!onConfirm} onClick={() => onConfirm?.(share.memberId)} aria-label={`${copy.confirm}: ${formatReportCurrency(share.amount)}, ${name}`} className={`${ACTION_CLASS} border-emerald-300/30 text-emerald-100 hover:bg-emerald-500/15`}>
                                        Confirmar
                                    </button>
                                ) : paidAt ? (
                                    <button type="button" disabled={!onRevert} onClick={() => onRevert?.(share.memberId)} aria-label={`${copy.undo}: ${name}`} className={`${ACTION_CLASS} border-white/[0.08] text-white/80 hover:border-white/[0.18]`}>
                                        Desfazer
                                    </button>
                                ) : (
                                    <span className={`${ACTION_CLASS} border-transparent text-white/40`}>Acertado</span>
                                )}
                            </li>
                            {reviewing && review ? <li className="bg-amber-300/[0.06] px-4 py-3 sm:hidden">{review}</li> : null}
                        </Fragment>
                    );
                })}
            </ul>

            {newlyReceived > 0 ? (
                <p className="bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-[1.5] text-white">
                    Ao salvar, abre {copy.next} de {formatReportCurrency(newlyReceived)} para você lançar {copy.where}. A confirmação só vale quando o lançamento for salvo.
                </p>
            ) : null}
        </SheetGroup>
    );
}
