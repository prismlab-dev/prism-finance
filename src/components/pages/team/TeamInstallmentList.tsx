import { useState } from "react";
import { extractCurrencyDigits, parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { parseDateOnlyToLocalDate } from "../../../lib/localDate";
import { InstallmentPlanWarning } from "../../transactions/InstallmentPlanWarning";
import type { InstallmentPlan } from "../../transactions/installmentPreview";
import { formatCurrencyBRL } from "../../transactions/transactionView";

const VISIBLE_ROWS = 3;

const shortMonth = (date: string) => parseDateOnlyToLocalDate(date)?.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") ?? date;

/** Parcelas em lista compacta no "Como vai ficar": o valor se ajusta clicando; o fim fica resumido. */
export function TeamInstallmentList({ plan, perInvoice }: { plan: InstallmentPlan; perInvoice: boolean }) {
    const [expanded, setExpanded] = useState(false);
    const { rows, count, hint, hiddenCount } = plan.preview;
    if (rows.length === 0) return <p className="shrink-0 text-xs text-white/55">{hint}</p>;

    const rest = rows.slice(VISIBLE_ROWS);
    // Só resume quando o resto é igual: valor diferente nunca fica escondido.
    const collapsed = !expanded && hiddenCount === 0 && rest.length > 1 && rest.every((row) => row.amount === rest[0].amount);
    const shown = collapsed ? rows.slice(0, VISIBLE_ROWS) : rows;

    return (
        <section aria-label="Prévia das parcelas" className="shrink-0 border-t border-white/[0.08] pt-3 text-[13px]">
            <p className="mb-1 text-xs text-white/55">{count} parcelas · clique para ajustar</p>
            <ul className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                {shown.map((row) => (
                    <li key={row.number} className="flex items-center gap-2 py-1">
                        <span className="flex-1 text-white/55">{row.number}/{count} · {perInvoice ? "fatura " : ""}{shortMonth(row.date)}</span>
                        <input
                            aria-label={`Valor da parcela ${row.number}`}
                            inputMode="numeric"
                            value={formatCurrencyBRL(row.amount)}
                            disabled={plan.disabled}
                            onFocus={(event) => event.currentTarget.select()}
                            onChange={(event) => plan.onAmountChange(row.number - 1, parseCurrencyDigitsToNumber(extractCurrencyDigits(event.target.value)))}
                            className="w-28 rounded-md border border-transparent bg-transparent px-1 text-right font-mono outline-none hover:border-white/[0.18] focus:border-accent/60"
                        />
                    </li>
                ))}
                {collapsed ? (
                    <li>
                        <button type="button" onClick={() => setExpanded(true)} className="flex w-full items-center gap-2 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
                            <span className="flex-1 text-white/55">{rest[0].number} a {count} · {shortMonth(rest[0].date)} a {shortMonth(rest[rest.length - 1].date)}</span>
                            <span className="pr-1 font-mono">{rest.length} × {formatCurrencyBRL(rest[0].amount)}</span>
                        </button>
                    </li>
                ) : null}
                {hiddenCount > 0 ? <li className="py-1 text-center text-xs text-white/40">E mais {hiddenCount} parcelas</li> : null}
            </ul>
            <InstallmentPlanWarning plan={plan} className="mt-3" />
        </section>
    );
}
