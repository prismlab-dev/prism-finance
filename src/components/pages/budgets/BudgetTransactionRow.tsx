import { CreditCard, Layers, Wallet } from "lucide-react";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";
import { getTransactionCategoryDisplay } from "../../../lib/transactionCategory";
import { formatReportCurrency } from "../planning/planningReportFormatting";
import type { BudgetTransactionEntry } from "./budgetUtils";

interface BudgetTransactionRowProps {
    entry: BudgetTransactionEntry;
    /** Nome da carteira ou do cartão usado. */
    sourceLabel: string | null;
    /** Fatura em que a compra no cartão caiu ("Fatura de janeiro"); null fora do cartão. */
    invoiceLabel?: string | null;
    /** Nomes dos outros orçamentos em que a despesa também entra. */
    alsoInLabels?: string[];
    /** Ausente para ocorrências projetadas, que ainda não existem como transação. */
    onOpen?: () => void;
}

const FALLBACK_COLOR = "#737373";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "25 nov" */
export function formatDayMonth(date: string): string {
    return `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1] ?? ""}`;
}

/** Linha de despesa: ícone e nome da categoria, carteira, valor. Pendentes ficam vazadas. */
export function BudgetTransactionRow({ entry, sourceLabel, invoiceLabel = null, alsoInLabels = [], onOpen }: BudgetTransactionRowProps) {
    const { transaction, isForecast } = entry;
    const category = getTransactionCategoryDisplay(transaction.category);
    const color = category.color ?? FALLBACK_COLOR;
    const SourceIcon = transaction.paymentMethod === "credit_card" ? CreditCard : Wallet;
    const CategoryIcon = getCategoryIconComponent(category.icon, "expense");

    const content = (
        <>
            <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isForecast ? "border border-dashed" : ""}`}
                style={isForecast ? { color: `${color}a6`, borderColor: `${color}59` } : { color, backgroundColor: `${color}1a`, border: `1px solid ${color}33` }}
            >
                <CategoryIcon size={18} />
            </span>

            <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                    <span className={`truncate text-sm ${isForecast ? "text-white/70" : "font-medium text-white"}`}>{transaction.description || category.displayLabel}</span>
                    {alsoInLabels.length > 0 ? (
                        <span className="shrink-0 text-amber-200/70" title={`Também em ${alsoInLabels.join(", ")}`} aria-label={`Também em ${alsoInLabels.join(", ")}`}>
                            <Layers size={12} />
                        </span>
                    ) : null}
                </span>
                <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/45">
                    <span className="min-w-0 truncate">{category.displayLabel}</span>
                    {sourceLabel ? (
                        <span className="inline-flex min-w-0 items-center overflow-hidden rounded-md border border-white/[0.07] bg-white/[0.04] text-[11px] leading-none text-white/60">
                            <span className="inline-flex min-w-0 items-center gap-1 px-1.5 py-1">
                                <SourceIcon size={11} className="shrink-0 text-white/40" />
                                <span className="truncate">{sourceLabel}</span>
                            </span>
                            {invoiceLabel ? <span className="shrink-0 border-l border-white/[0.07] px-1.5 py-1 text-white/45">{invoiceLabel}</span> : null}
                        </span>
                    ) : null}
                </span>
            </span>

            <span className="flex w-28 shrink-0 flex-col items-end gap-1">
                <span className={`text-sm tabular-nums ${isForecast ? "text-white/55" : "font-semibold text-white"}`}>{formatReportCurrency(transaction.value)}</span>
                <span className="whitespace-nowrap text-[11px] tabular-nums text-white/35">
                    {transaction.paymentMethod === "credit_card" ? "Comprado em" : isForecast ? "Vence em" : "Pago em"} {formatDayMonth(transaction.date)}
                </span>
            </span>
        </>
    );
    const rowClassName = "flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left";

    if (!onOpen) {
        return <li className={rowClassName}>{content}</li>;
    }

    return (
        <li>
            <button
                type="button"
                onClick={onOpen}
                className={`${rowClassName} outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-sky-400/60`}
                title="Abrir em Transações"
            >
                {content}
            </button>
        </li>
    );
}
