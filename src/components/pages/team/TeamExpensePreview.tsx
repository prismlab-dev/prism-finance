import type { TeamSplitMode } from "../../../context/finance/teamExpense";
import type { TeamShareStatus } from "../../../context/team/teamShareStatus";
import type { TeamMember } from "../../../context/teamTypes";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { PreviewFigure } from "../../modal/RegistryModal";
import { formatReportCurrency } from "../planning/planningReportFormatting";

// Listras para o trecho ainda não recebido da barra.
const PENDING_STRIPES = "repeating-linear-gradient(135deg, rgb(252 211 77 / 0.45) 0 4px, rgb(252 211 77 / 0.18) 4px 8px)";

interface TeamExpensePreviewProps {
    isIncome: boolean;
    total: number;
    mode: TeamSplitMode;
    members: TeamMember[];
    /** Parte de cada incluído na divisão. */
    shares: Map<string, number>;
    /** Porcentagem digitada por membro, só no modo porcentagem. */
    percents?: Map<string, number>;
    myId: string | undefined;
    installments: boolean;
    /** Acertos (só na edição), já com o que foi confirmado no formulário. */
    settlements?: TeamShareStatus[];
}

const sum = (values: number[]) => values.reduce((acc, value) => acc + value, 0);
const joinNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : names[0]);

/** "Como vai ficar" da equipe: minha parte e quanto cada um deve (ou recebe). */
export function TeamExpensePreview({ isIncome, total, mode, members, shares, percents, myId, installments, settlements }: TeamExpensePreviewProps) {
    if (mode === "team") return <PreviewFigure label="Custo da equipe" value={formatReportCurrency(total)} />;

    const firstName = (memberId: string) => (members.find((member) => member.uid === memberId)?.displayName ?? "Ex-membro").split(" ")[0];
    const mine = myId ? shares.get(myId) : undefined;
    const others = [...shares].filter(([memberId]) => memberId !== myId);
    const hasSettlements = Boolean(settlements?.length);
    const ofTotal = total > 0 ? `de ${formatReportCurrency(total)}${installments ? " no total" : ""}` : undefined;
    // No celular a lista não aparece: quando as partes são iguais, vira uma frase junto da minha.
    const sameShare = total > 0 && others.length > 0 && others.every(([, amount]) => amount === others[0][1]);
    const several = others.length > 1;
    const mobileDebts = sameShare
        ? `${joinNames(others.map(([memberId]) => firstName(memberId)))} ${isIncome ? "recebe" : "deve"}${several ? "m" : ""} ${formatReportCurrency(others[0][1])}${several ? " cada" : ""}`
        : null;

    const pending = settlements?.filter((share) => !share.paid) ?? [];
    const missing = sum(pending.map((share) => share.amount));
    const settledTotal = sum((settlements ?? []).map((share) => share.amount));
    const claimers = pending.filter((share) => share.claim).map((share) => `${firstName(share.memberId)} avisou que pagou`);

    return (
        <>
            <div className={`shrink-0 ${hasSettlements ? "hidden sm:block" : ""}`}>
                <PreviewFigure label="Minha parte" value={formatReportCurrency(mine ?? 0)} sub={mine === undefined ? "fora da divisão" : ofTotal} />
                {!hasSettlements && mobileDebts ? <p className="text-xs text-white/40 sm:hidden">{mobileDebts}</p> : null}
            </div>

            {!hasSettlements && others.length > 0 ? (
                <div className="hidden shrink-0 border-t border-white/[0.08] pt-3 sm:block">
                    <p className="mb-1.5 text-xs text-white/55">{isIncome ? "Você repassa" : "Cada um te deve"}{installments ? ", no total" : ""}</p>
                    <ul className="flex flex-col gap-1.5">
                        {others.map(([memberId, amount]) => {
                            const member = members.find((item) => item.uid === memberId);
                            const percent = percents?.get(memberId);
                            return (
                                <li key={memberId} className="flex items-center gap-2 text-sm">
                                    <BeneficiaryAvatar beneficiary={{ name: firstName(memberId), avatarImage: member?.photoUrl ?? null, avatarColor: "#374151" }} className="h-6 w-6 shrink-0 rounded-full border border-white/[0.08]" />
                                    <span className="min-w-0 flex-1 truncate">{firstName(memberId)}</span>
                                    {percent ? <span className="text-xs text-white/40">{percent.toLocaleString("pt-BR")}%</span> : null}
                                    <span className="font-mono text-[13px]">{formatReportCurrency(amount)}</span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : null}

            {settlements?.length ? (
                <div className="shrink-0 sm:border-t sm:border-white/[0.08] sm:pt-3.5">
                    <PreviewFigure
                        label={missing > 0 ? (isIncome ? "Falta repassar" : "Falta receber") : isIncome ? "Tudo repassado" : "Tudo recebido"}
                        value={formatReportCurrency(missing)}
                    />
                    <p className="mt-0.5 text-xs text-white/40">
                        de {formatReportCurrency(settledTotal)}
                        <span className="hidden sm:inline">{claimers.length ? ` · ${claimers.join(", ")}` : ""}</span>
                        <span className="sm:hidden">{mine === undefined ? "" : ` · minha parte ${formatReportCurrency(mine)}`}</span>
                    </p>
                    <div className="mt-2 hidden h-2 gap-0.5 overflow-hidden rounded-full sm:flex" aria-hidden="true">
                        {settlements.map((share) => (
                            <span
                                key={share.memberId}
                                // Verde: recebido; amarelo: avisou que pagou, falta confirmar; listrado: pendente.
                                className={`h-full ${share.paid ? "bg-emerald-400" : share.claim ? "bg-amber-300" : ""}`}
                                style={{ flexGrow: share.amount, flexBasis: 0, backgroundImage: share.paid || share.claim ? undefined : PENDING_STRIPES }}
                            />
                        ))}
                    </div>
                </div>
            ) : null}
        </>
    );
}
