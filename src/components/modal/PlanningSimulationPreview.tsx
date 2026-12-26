import { splitAmountAcrossInstallments } from "../../context/finance/helpers";
import { formatMonthLabel, shiftMonth } from "../../lib/monthKey";
import { formatCurrencyBRL } from "../transactions/transactionView";
import { PreviewFigure } from "./RegistryModal";

const VISIBLE_INSTALLMENTS = 24;

interface PlanningSimulationPreviewProps {
    tone: "income" | "expense";
    amount: number;
    monthKey: string;
    /** `null` = sem parcelamento; fora disso, a quantidade digitada (pode ser inválida). */
    installmentCount: number | null;
}

const formatMoney = (value: number) => `R$ ${formatCurrencyBRL(value)}`;
const formatMonthInline = (monthKey: string) => formatMonthLabel(monthKey).toLowerCase();

/** Coluna "Como vai ficar" da projeção: o total e, se parcelada, quanto cai em cada mês. */
export function PlanningSimulationPreview({ tone, amount, monthKey, installmentCount }: PlanningSimulationPreviewProps) {
    const note = "É uma simulação: não cria lançamento.";

    if (installmentCount === null) {
        return <PreviewFigure label={`${tone === "income" ? "Entra" : "Sai"} em ${formatMonthInline(monthKey)}`} value={formatMoney(amount)} sub={note} />;
    }

    if (!Number.isInteger(installmentCount) || installmentCount < 2 || Math.round(amount * 100) < installmentCount) {
        return <PreviewFigure label="Total parcelado" value={formatMoney(amount)} sub="Informe o valor total e pelo menos 2 parcelas para ver mês a mês." />;
    }

    const parts = splitAmountAcrossInstallments(amount, installmentCount);
    const hidden = parts.length - VISIBLE_INSTALLMENTS;

    return (
        <>
            <PreviewFigure
                label={`Total em ${parts.length} parcelas`}
                value={formatMoney(amount)}
                sub={`De ${formatMonthInline(monthKey)} a ${formatMonthInline(shiftMonth(monthKey, parts.length - 1))}. ${note}`}
            />
            <ol aria-label="Parcelas mês a mês" className="shrink-0 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] text-sm">
                {parts.slice(0, VISIBLE_INSTALLMENTS).map((part, index) => (
                    <li key={index} className="flex items-baseline justify-between gap-3 px-3 py-2">
                        <span className="min-w-0 truncate text-white/55">
                            {index + 1}. {formatMonthLabel(shiftMonth(monthKey, index))}
                        </span>
                        <span className="font-mono text-[13px] whitespace-nowrap">{formatMoney(part)}</span>
                    </li>
                ))}
                {hidden > 0 ? (
                    <li className="px-3 py-2 text-xs text-white/40">
                        e mais {hidden} {hidden === 1 ? "parcela" : "parcelas"}
                    </li>
                ) : null}
            </ol>
        </>
    );
}
