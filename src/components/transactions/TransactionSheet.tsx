import type { KeyboardEvent, ReactNode } from "react";

// Peças do modal de transação "ficha" (direção A): um esqueleto único para receita, despesa e cartão.

export type TransactionSheetKind = "income" | "spending" | "card";

const KIND_OPTIONS: { value: TransactionSheetKind; label: string }[] = [
    { value: "income", label: "Receita" },
    { value: "spending", label: "Despesa" },
    { value: "card", label: "Cartão" },
];

interface TransactionTypeSwitchProps {
    value: TransactionSheetKind;
    /** Sem handler (edição, fluxos com dados pré-preenchidos) o tipo fica travado. */
    onChange?: (value: TransactionSheetKind) => void;
    disabled?: boolean;
}

export function TransactionTypeSwitch({ value, onChange, disabled = false }: TransactionTypeSwitchProps) {
    const locked = !onChange;
    return (
        <div role="radiogroup" aria-label="Tipo da transação" className="inline-flex gap-0.5 rounded-[10px] border border-white/[0.08] bg-white/[0.04] p-[3px] text-sm">
            {KIND_OPTIONS.map((option) => {
                const active = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={disabled || (locked && !active)}
                        onClick={() => !active && onChange?.(option.value)}
                        className={`rounded-[7px] px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            active ? "bg-accent/[0.12] text-accent-bright" : locked ? "text-white/25" : "text-white/55 hover:text-white"
                        } ${locked ? "cursor-default" : ""}`}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

interface SheetAmountProps {
    autoFocus?: boolean;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    /** Nome acessível do campo. */
    label?: string;
}

export function SheetAmount({ value, onChange, disabled = false, autoFocus = false, label = "Valor" }: SheetAmountProps) {
    // Input transparente sobre o texto formatado: os centavos ficam apagados como no desenho, e a fonte mono mantém o cursor alinhado.
    const text = value || "R$ 0,00";
    const comma = text.lastIndexOf(",");
    const whole = comma >= 0 ? text.slice(0, comma) : text;
    const cents = comma >= 0 ? text.slice(comma) : "";
    return (
        <div className="relative font-mono text-[40px] leading-none tracking-[-0.02em] sm:text-[44px]">
            <span aria-hidden="true" className={`pointer-events-none block whitespace-pre ${value ? (disabled ? "text-white/60" : "text-white") : "text-white/30"}`}>
                {whole}
                <span className="text-white/30">{cents}</span>
            </span>
            <input
                aria-label={label}
                autoFocus={autoFocus}
                className="absolute inset-0 w-full bg-transparent text-transparent caret-accent outline-none selection:bg-accent/30 disabled:cursor-not-allowed"
                inputMode="numeric"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                onFocus={(event) => event.currentTarget.select()}
                disabled={disabled}
            />
        </div>
    );
}

export function SheetGroup({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
    return (
        <section>
            <h3 className="mb-1.5 ml-1 flex justify-between gap-3 text-[11px] uppercase tracking-[0.08em] text-white/40">
                <span>{title}</span>
                {aside ? <span className="normal-case tracking-normal">{aside}</span> : null}
            </h3>
            <div className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08]">{children}</div>
        </section>
    );
}

/** Linha rótulo → controle. O controle ocupa a coluna toda; use SHEET_TRIGGER_CLASS nos gatilhos. */
export function SheetRow({ label, meta, invalid = false, children }: { label: string; meta?: ReactNode; invalid?: boolean; children: ReactNode }) {
    return (
        <div className={`grid min-h-12 grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3 px-3.5 transition-colors focus-within:bg-white/[0.03] focus-within:shadow-[inset_2px_0_0_var(--color-accent)] sm:grid-cols-[120px_minmax(0,1fr)_auto] ${invalid ? "shadow-[inset_2px_0_0_#fca5a5]" : ""}`}>
            <span className="text-sm text-white/55">{label}</span>
            <div className="min-w-0">{children}</div>
            {meta ? <span className="col-start-2 pb-2 font-mono text-xs text-white/40 sm:col-start-3 sm:pb-0">{meta}</span> : null}
        </div>
    );
}

/** Gatilho sem moldura para comboboxes dentro de uma SheetRow. */
export const SHEET_TRIGGER_CLASS = "flex min-h-12 w-full items-center justify-between bg-transparent py-2 text-left text-sm text-white outline-none";
/** Gatilho em pílula para a linha de chips abaixo do valor. */
export const SHEET_CHIP_CLASS = "inline-flex h-7 items-center gap-1.5 rounded-full border border-white/[0.08] px-2.5 text-xs text-white/60 transition-colors hover:border-white/[0.18] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";
/** Chip com escolha diferente do padrão (ex.: Parcelada): borda teal, texto claro. */
export const SHEET_CHIP_ACTIVE_CLASS = "border-accent/40! text-white!";

export interface SheetToggleOption<T extends string> {
    value: T;
    label: string;
    /** Cor da bolinha (classe bg-*). */
    dotClassName: string;
    disabled?: boolean;
    title?: string;
}

/** Chip de dois estados (Pago/Pendente, Lançado/Previsto): clicar alterna. */
export function SheetToggleChip<T extends string>({ label, options, value, onChange, disabled = false }: { label: string; options: [SheetToggleOption<T>, SheetToggleOption<T>]; value: T; onChange: (value: T) => void; disabled?: boolean }) {
    const current = options.find((option) => option.value === value) ?? options[0];
    const next = options.find((option) => option.value !== current.value)!;
    const locked = disabled || Boolean(next.disabled);
    return (
        <button
            type="button"
            aria-label={`${label}: ${current.label}`}
            title={locked ? current.title : `${current.title ?? current.label} · clique para ${next.label.toLowerCase()}`}
            disabled={locked}
            onClick={() => onChange(next.value)}
            className={`${SHEET_CHIP_CLASS} text-white/85 disabled:cursor-default disabled:hover:border-white/[0.08]`}
        >
            <span className={`h-[7px] w-[7px] rounded-full ${current.dotClassName}`} aria-hidden="true" />
            {current.label}
        </button>
    );
}

export const SAVE_KEY = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl+";

/** O que salvar vai criar, embaixo dos botões; os atalhos ficam nos próprios botões. */
export function sheetSaveHint({ mode, installmentCount, recurrenceCount, perInvoice = false }: { mode: string; installmentCount?: string; recurrenceCount?: string; perInvoice?: boolean }): string | undefined {
    const count = Number(installmentCount);
    if (mode === "installment" && count >= 2) return `Cria ${count} lançamentos, um por ${perInvoice ? "fatura" : "mês"}`;
    if (mode === "recurring") return Number(recurrenceCount) > 0 ? `Repete por ${Number(recurrenceCount)} meses` : "Repete todo mês, sem data para acabar";
    return undefined;
}

/** Enter num campo de texto salva; com Ctrl/⌘, salva e continua. Quem tratou o Enter antes (autocompletar) chama preventDefault. */
export function handleSheetKeyDown(event: KeyboardEvent<HTMLElement>, { submit, saveAndContinue }: { submit: () => void; saveAndContinue?: () => void }) {
    if (event.key !== "Enter" || event.defaultPrevented || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof HTMLInputElement) || event.target.type === "file" || event.target.closest("[data-modal-overlay-root]")) return;
    event.preventDefault();
    if ((event.ctrlKey || event.metaKey) && saveAndContinue) saveAndContinue();
    else submit();
}
