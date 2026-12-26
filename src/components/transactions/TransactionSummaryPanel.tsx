import { useMemo, type ReactNode } from "react";
import { X } from "lucide-react";
import { useFinanceCreditCardInvoices, type CreditCard, type Wallet } from "../../context/FinanceContext";
import { getCreditCardInvoiceOpenAmount } from "../../context/finance/invoiceStatus";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { Kbd } from "../ui/Kbd";
import { SAVE_KEY } from "./TransactionSheet";
import { formatCurrencyBRL } from "./transactionView";

// Coluna "Como vai ficar" do modal de transação: o efeito do lançamento e os botões de salvar.

interface SummaryPanelProps {
    onClose: () => void;
    closeDisabled?: boolean;
    children?: ReactNode;
    actions: ReactNode;
}

export function SummaryPanel({ onClose, closeDisabled = false, children, actions }: SummaryPanelProps) {
    return (
        <aside className="flex max-h-[45%] min-h-0 shrink-0 flex-col gap-4 border-t border-white/[0.08] bg-white/[0.02] p-5 sm:max-h-none sm:w-80 sm:border-t-0 sm:border-l">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-white/40">
                <span>Como vai ficar</span>
                <IconButton onClick={onClose} disabled={closeDisabled} aria-label="Fechar modal" title="Fechar">
                    <X size={15} />
                </IconButton>
            </div>
            <div className="elegant-scrollbar flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">{children}</div>
            <div className="flex shrink-0 flex-col gap-2">{actions}</div>
        </aside>
    );
}

function BigFigure({ label, value, sub }: { label: string; value: number; sub?: string }) {
    return (
        <div aria-live="polite">
            <p className="mb-1 text-xs text-white/55">{label}</p>
            <p className="font-mono text-[22px] leading-tight">R$ {formatCurrencyBRL(value)}</p>
            {sub ? <p className="mt-0.5 text-xs text-white/40">{sub}</p> : null}
        </div>
    );
}

/** Saldo da carteira depois do lançamento. `delta` já vem com sinal (despesa negativa). */
export function WalletImpact({ wallet, delta, note }: { wallet: Wallet | undefined; delta: number; note?: string }) {
    if (!wallet) return null;
    return <BigFigure label={`Saldo ${wallet.name}`} value={wallet.balance + delta} sub={note ?? (delta ? `era R$ ${formatCurrencyBRL(wallet.balance)}` : undefined)} />;
}

/** Limite livre do cartão depois da compra: a dívida em aberto de todas as faturas mais o que entra agora. */
export function CardLimitImpact({ card, delta, note }: { card: CreditCard | null; delta: number; note?: string }) {
    const invoices = useFinanceCreditCardInvoices();
    const used = useMemo(() => (card ? invoices.filter((invoice) => invoice.creditCardId === card.id).reduce((sum, invoice) => sum + getCreditCardInvoiceOpenAmount(invoice), 0) : 0), [card, invoices]);
    if (!card || card.limit <= 0) return null;
    const free = card.limit - used;
    const share = (value: number) => `${Math.min(Math.max(value / card.limit, 0), 1) * 100}%`;
    return (
        <div>
            <BigFigure label={`Limite livre do ${card.name}`} value={free - delta} sub={note ?? `${delta ? `era R$ ${formatCurrencyBRL(free)} · ` : ""}limite R$ ${formatCurrencyBRL(card.limit)}`} />
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
                <span className="h-full bg-white/30" style={{ width: share(used) }} />
                <span className="h-full bg-accent" style={{ width: share(delta) }} />
            </div>
        </div>
    );
}

interface SaveButtonsProps {
    submitting: boolean;
    justSaved: boolean;
    submitLabel: string;
    onSubmit: () => void;
    /** Omita para esconder "Salvar e continuar" (edição). */
    onContinue?: () => void;
    continueDisabled?: boolean;
    submitDisabled?: boolean;
    /** O que salvar vai criar (parcelas, recorrência). */
    hint?: string;
}

/** "Salvar e continuar" em cima, "Salvar" embaixo; cada botão mostra o próprio atalho. */
export function SummarySaveButtons({ submitting, justSaved, submitLabel, onSubmit, onContinue, continueDisabled = false, submitDisabled = false, hint }: SaveButtonsProps) {
    return (
        <>
            {onContinue ? (
                <Button variant="ghost" onClick={onContinue} disabled={submitting || continueDisabled} aria-live="polite" aria-keyshortcuts={SAVE_KEY === "⌘" ? "Meta+Enter" : "Control+Enter"} className={`h-10 w-full gap-2 ${justSaved ? "text-accent-bright!" : ""}`}>
                    {justSaved && !submitting ? "Salvo!" : "Salvar e continuar"}
                    <Kbd keys={["⌘", "Enter"]} />
                </Button>
            ) : null}
            <Button variant="primary" onClick={onSubmit} disabled={submitting || submitDisabled} aria-keyshortcuts="Enter" className="h-10 w-full gap-2">
                {submitting ? <span className="animate-pulse motion-reduce:animate-none">Salvando...</span> : submitLabel}
                {submitting ? null : <Kbd keys={["Enter"]} />}
            </Button>
            {hint ? <p className="text-center text-xs text-white/40">{hint}</p> : null}
        </>
    );
}
