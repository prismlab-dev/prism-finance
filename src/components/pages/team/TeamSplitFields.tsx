import type { TeamSplitMode } from "../../../context/finance/teamExpense";
import type { TeamMember } from "../../../context/teamTypes";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { SHEET_CHIP_ACTIVE_CLASS, SHEET_CHIP_CLASS, SheetGroup } from "../../transactions/TransactionSheet";
import { formatReportCurrency } from "../planning/planningReportFormatting";

const SPLIT_MODES: { value: TeamSplitMode; label: string }[] = [
    { value: "equal", label: "Igual" },
    { value: "percent", label: "Porcentagem" },
    { value: "fixed", label: "Valor fixo" },
    { value: "team", label: "100% equipe" },
];

export interface TeamSplitMemberState {
    included: boolean;
    value: string;
    /** Recebimento já confirmado desta parte; guardado na própria despesa. */
    paidAt?: string;
    /** Parte dela que já tinha vindo por acertos quando foi confirmada. */
    settledAmount?: number;
}

interface TeamSplitFieldsProps {
    members: TeamMember[];
    myId: string | undefined;
    total: number;
    mode: TeamSplitMode;
    onModeChange: (mode: TeamSplitMode) => void;
    state: Record<string, TeamSplitMemberState>;
    onStateChange: (memberId: string, next: TeamSplitMemberState) => void;
    /** Parte de cada incluído, já calculada. */
    shares: Map<string, number>;
    /** Falta (positivo) ou sobra (negativo) para a divisão fechar. */
    remainder: number;
    /** Salvar falhou com a divisão aberta: marca o último campo. */
    invalid?: boolean;
    disabled?: boolean;
}

export function TeamSplitFields({ members, myId, total, mode, onModeChange, state, onStateChange, shares, remainder, invalid = false, disabled = false }: TeamSplitFieldsProps) {
    const needsValues = mode === "percent" || mode === "fixed";
    const distributed = Math.min(1, Math.max(0, 1 - remainder / (mode === "percent" ? 100 : total || 1)));
    const unit = (value: number) => (mode === "percent" ? `${value.toLocaleString("pt-BR")}%` : formatReportCurrency(value));
    const lastIncludedId = [...members].reverse().find((member) => state[member.uid]?.included)?.uid;
    const tone = remainder < 0 ? { bar: "bg-red-300", text: "text-red-300" } : remainder === 0 ? { bar: "bg-emerald-400", text: "text-emerald-400" } : { bar: "bg-amber-300", text: "text-amber-300" };

    return (
        <SheetGroup title="Divisão">
            <div className="flex min-h-[52px] items-center gap-3 px-3.5 py-2">
                <span className="hidden w-[120px] shrink-0 text-sm text-white/55 sm:block">Modo</span>
                <div role="radiogroup" aria-label="Modo da divisão" className="grid min-w-0 flex-1 grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                    {SPLIT_MODES.map((option) => (
                        <button key={option.value} type="button" role="radio" aria-checked={mode === option.value} disabled={disabled} onClick={() => onModeChange(option.value)} className={`${SHEET_CHIP_CLASS} ${mode === option.value ? SHEET_CHIP_ACTIVE_CLASS : ""}`}>
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            {mode === "team" ? (
                <p className="px-3.5 py-4 text-sm text-white/55">O custo é da equipe inteira. Ninguém fica devendo para quem pagou.</p>
            ) : (
                <ul className="divide-y divide-white/[0.08]">
                    {members.map((member) => {
                        const current = state[member.uid] ?? { included: false, value: "" };
                        const isMe = member.uid === myId;
                        const flagged = invalid && member.uid === lastIncludedId;
                        return (
                            <li key={member.uid} className="flex min-h-12 items-center gap-2.5 px-3.5 py-2 focus-within:bg-white/[0.03]">
                                <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={current.included}
                                    aria-label={`Incluir ${member.displayName} na divisão`}
                                    disabled={disabled}
                                    onClick={() => onStateChange(member.uid, { ...current, included: !current.included })}
                                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed"
                                >
                                    {/* Ponto de seleção antes da foto; o check em cima do rosto fica para os acertos. */}
                                    <span className={`h-2 w-2 shrink-0 rounded-full transition-colors ${current.included ? "bg-accent" : "bg-white/15"}`} />
                                    <BeneficiaryAvatar
                                        beneficiary={{ name: member.displayName, avatarImage: member.photoUrl, avatarColor: "#374151" }}
                                        className={`h-7 w-7 shrink-0 rounded-full border border-white/[0.08] transition-[filter] ${current.included ? "" : "brightness-[0.35] grayscale"}`}
                                    />
                                    <span className={`truncate text-sm ${current.included ? "text-white" : "text-white/40"}`}>
                                        <span className="sm:hidden">{isMe ? "Você" : member.displayName.split(" ")[0]}</span>
                                        <span className="hidden sm:inline">{member.displayName}{isMe ? " (você)" : ""}</span>
                                    </span>
                                </button>

                                {current.included && needsValues ? (
                                    <label className={`flex h-8 w-24 shrink-0 items-center gap-1 rounded-lg border px-2 focus-within:border-accent/60 sm:w-28 ${flagged ? "border-red-300" : "border-white/[0.08]"}`}>
                                        {mode === "fixed" ? <span className="text-xs text-white/40">R$</span> : null}
                                        <input
                                            aria-label={`${mode === "percent" ? "Porcentagem" : "Valor"} de ${member.displayName}`}
                                            aria-invalid={flagged}
                                            inputMode="decimal"
                                            disabled={disabled}
                                            value={current.value}
                                            placeholder="0"
                                            onChange={(event) => onStateChange(member.uid, { ...current, value: event.target.value })}
                                            className="w-full min-w-0 bg-transparent text-right font-mono text-[13px] text-white outline-none placeholder:text-white/30"
                                        />
                                        {mode === "percent" ? <span className="text-xs text-white/40">%</span> : null}
                                    </label>
                                ) : null}

                                <span className={`w-24 shrink-0 whitespace-nowrap text-right font-mono text-[13px] ${current.included ? "text-white/55" : "text-white/40"}`}>
                                    {current.included ? formatReportCurrency(shares.get(member.uid) ?? 0) : "Fora"}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}

            {needsValues ? (
                <div className="flex flex-col gap-1.5 px-3.5 py-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                        <div className={`h-full rounded-full transition-[width] motion-reduce:transition-none ${tone.bar}`} style={{ width: `${distributed * 100}%` }} />
                    </div>
                    <span aria-live="polite" className={`text-xs ${tone.text}`}>
                        {remainder === 0 ? `Divisão fechada${mode === "percent" ? ": 100%" : ""}` : remainder > 0 ? `Falta distribuir ${unit(remainder)}` : `Passou ${unit(-remainder)} do total`}
                    </span>
                </div>
            ) : null}
        </SheetGroup>
    );
}
