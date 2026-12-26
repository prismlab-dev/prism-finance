import type { CreditCardInvoice } from "../../../context/FinanceContext";
import { roundToCents } from "../../../context/finance/helpers";
import { getCreditCardInvoiceOpenAmount } from "../../../context/finance/invoiceStatus";
import { getLocalTodayDate, parseAppDate } from "../../../lib/localDate";
import { formatCurrencyBRL } from "../../transactions/transactionView";

function formatShortDate(value: string, options: Intl.DateTimeFormatOptions = {}): string {
    return parseAppDate(value)?.toLocaleDateString("pt-BR", options) ?? value;
}

const money = (value: number) => `R$ ${formatCurrencyBRL(value)}`;

/** Recibo da fatura em "Como vai ficar". `payment` nulo (valor inválido) mostra a fatura como está hoje. */
export function InvoiceReceipt({ invoice, payment }: { invoice: CreditCardInvoice; payment: number | null }) {
    const openAmount = getCreditCardInvoiceOpenAmount(invoice);
    const remaining = Math.max(0, roundToCents(openAmount - (payment ?? 0)));
    const dueDay = formatShortDate(invoice.dueDate, { day: "2-digit", month: "2-digit" });
    const status =
        payment === null
            ? { text: "como está hoje", className: "text-white/40" }
            : remaining === 0
              ? { text: "Fatura quitada", className: "text-emerald-300" }
              : { text: invoice.dueDate.slice(0, 10) < getLocalTodayDate() ? `Segue vencida desde ${dueDay}` : `Segue em aberto até ${dueDay}`, className: "text-amber-200" };

    return (
        <div className="shrink-0 rounded-xl border border-white/[0.08] bg-surface text-[13px] text-white/55">
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 p-3.5">
                <Line label="Fechamento" value={formatShortDate(invoice.closingDate)} />
                <Line label="Vencimento" value={formatShortDate(invoice.dueDate)} />
                <Line label="Total da fatura" value={money(invoice.totalAmount)} />
                {invoice.paidAmount > 0 ? <Line label="Já pago" value={`− ${money(invoice.paidAmount)}`} valueClassName="text-emerald-300" /> : null}
                <Line label="Saldo em aberto" value={money(openAmount)} />
                <Line label="Este pagamento" value={payment === null ? "—" : `− ${money(payment)}`} valueClassName={payment === null ? "text-white/40" : "text-emerald-300"} />
            </dl>
            <div aria-hidden="true" className="relative mx-3 border-t border-dashed border-white/25">
                <span className="absolute -left-[19px] -top-[7px] h-3 w-3 rounded-full border border-white/[0.08] bg-surface" />
                <span className="absolute -right-[19px] -top-[7px] h-3 w-3 rounded-full border border-white/[0.08] bg-surface" />
            </div>
            <div aria-live="polite" className="px-3.5 pb-3.5 pt-3">
                <p>Resta na fatura</p>
                <p className="mt-0.5 font-mono text-[22px] leading-tight text-white">{money(remaining)}</p>
                <p className={`text-xs ${status.className}`}>{status.text}</p>
            </div>
        </div>
    );
}

function Line({ label, value, valueClassName = "text-white" }: { label: string; value: string; valueClassName?: string }) {
    return (
        <>
            <dt>{label}</dt>
            <dd className={`text-right font-mono tabular-nums ${valueClassName}`}>{value}</dd>
        </>
    );
}
