import { CalendarDays, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { extractCurrencyDigits, formatCurrencyFromDigits } from "../../lib/currencyMask";
import { monthKeyToDate } from "../../lib/monthKey";
import { capitalizeLabel } from "../../lib/primitives";
import { MonthGridPanel } from "../common/MonthGridPanel";
import { AnchoredOverlay } from "../transactions/AnchoredOverlay";
import { TransactionFieldIcon } from "../transactions/TransactionFieldIcon";
import { SHEET_TRIGGER_CLASS, SheetAmount, SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { SegmentedControl, type SegmentedOption } from "../ui/SegmentedControl";
import { ModalStructure } from "./ModalStructure";
import { PlanningSimulationPreview } from "./PlanningSimulationPreview";
import { REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "./RegistryModal";

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
});

export interface PlanningSimulationModalDraft {
    description: string;
    amountInput: string;
    monthKey: string;
    tone: "income" | "expense";
    /** Preenchido (>= 2) só para despesa parcelada; `amountInput` é o valor total. */
    installmentCount: number | null;
}

interface PlanningSimulationModalInitialValues {
    description: string;
    amount: number;
    monthKey: string;
    tone: "income" | "expense";
    installmentCount?: number;
}

type PlanningSimulationKind = "income" | "expense" | "installment_expense";

interface PlanningSimulationModalProps {
    tone: "income" | "expense";
    monthKey: string;
    initialValues?: PlanningSimulationModalInitialValues;
    title?: string;
    onSubmit: (draft: PlanningSimulationModalDraft) => Promise<void> | void;
}

const KIND_ACTIVE_CLASS = "bg-accent/[0.12] text-accent-bright";

const KIND_OPTIONS: SegmentedOption<PlanningSimulationKind>[] = [
    { value: "income", label: "Receita", activeClassName: KIND_ACTIVE_CLASS },
    { value: "expense", label: "Despesa", activeClassName: KIND_ACTIVE_CLASS },
    { value: "installment_expense", label: "Parcelada", title: "Despesa parcelada", activeClassName: KIND_ACTIVE_CLASS },
];

const DEFAULT_INSTALLMENT_COUNT_INPUT = "2";

function resolveInitialKind(tone: "income" | "expense", initialValues?: PlanningSimulationModalInitialValues): PlanningSimulationKind {
    if (!initialValues) {
        return tone;
    }

    return initialValues.tone === "expense" && initialValues.installmentCount ? "installment_expense" : initialValues.tone;
}


export function formatMonthDisplay(monthKey: string): string {
    const parsed = monthKeyToDate(monthKey);
    if (!parsed) {
        return "Selecione um mês";
    }

    return capitalizeLabel(MONTH_LABEL_FORMATTER.format(parsed));
}

function formatAmountInputFromNumber(amount: number): string {
    const cents = Math.round(Math.max(0, Math.abs(amount)) * 100);
    return formatCurrencyFromDigits(String(cents));
}

interface PlanningMonthFieldProps {
    value: string;
    onChange: (value: string) => void;
    /** Com ele, o campo aceita ficar vazio: mostra o texto e ganha um botão para limpar. */
    emptyLabel?: string;
    label?: string;
    /** Sem moldura nem ícone, para dentro de uma SheetRow. */
    bare?: boolean;
}

export function PlanningMonthField({ value, onChange, emptyLabel, label = "Mês", bare = false }: PlanningMonthFieldProps) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const overlayRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const handleOutsideClick = (event: MouseEvent) => {
            if (!containerRef.current || containerRef.current.contains(event.target as Node) || overlayRef.current?.contains(event.target as Node)) {
                return;
            }

            setIsOpen(false);
        };

        const handleEscapeKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsOpen(false);
                triggerRef.current?.focus();
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("keydown", handleEscapeKey);

        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("keydown", handleEscapeKey);
        };
    }, [isOpen]);

    return (
        <div ref={containerRef} className="relative flex flex-col">
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setIsOpen((current) => !current)}
                className={bare ? SHEET_TRIGGER_CLASS : "flex h-[50px] w-full items-center justify-between rounded-xl border border-white/[0.1] bg-black/35 px-3 text-left text-sm text-white transition-colors hover:border-white/[0.2] focus-visible:border-white/[0.26] focus-visible:outline-none"}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={bare ? `${label}: ${!value && emptyLabel ? emptyLabel : formatMonthDisplay(value)}` : label}
            >
                <span className="flex min-w-0 items-center gap-2">
                    {bare ? null : <TransactionFieldIcon icon={CalendarDays} className="text-emerald-200/85" />}
                    <span className={`truncate ${!value && emptyLabel ? "text-white/45" : ""}`}>{!value && emptyLabel ? emptyLabel : formatMonthDisplay(value)}</span>
                </span>
                <ChevronDown size={15} className={`shrink-0 text-white/65 transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>

            <AnchoredOverlay
                anchorRef={triggerRef}
                overlayRef={overlayRef}
                isOpen={isOpen}
                overlayWidth={240}
                surface="glass" className="p-2.5"
            >
                <MonthGridPanel
                    selectedMonth={value}
                    onMonthChange={(monthKey) => {
                        onChange(monthKey);
                        setIsOpen(false);
                    }}
                />
                {emptyLabel && value ? (
                    <button
                        type="button"
                        onClick={() => {
                            onChange("");
                            setIsOpen(false);
                        }}
                        className="mt-1.5 w-full rounded-lg px-2 py-1.5 text-xs text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                        {emptyLabel}
                    </button>
                ) : null}
            </AnchoredOverlay>
        </div>
    );
}

export function PlanningSimulationModal({ tone, monthKey, initialValues, title = "Nova projeção", onSubmit }: PlanningSimulationModalProps) {
    const [selectedKind, setSelectedKind] = useState<PlanningSimulationKind>(() => resolveInitialKind(tone, initialValues));
    const [installmentCountInput, setInstallmentCountInput] = useState(String(initialValues?.installmentCount ?? DEFAULT_INSTALLMENT_COUNT_INPUT));
    const [selectedMonthKey, setSelectedMonthKey] = useState(initialValues?.monthKey ?? monthKey);
    const [description, setDescription] = useState(initialValues?.description ?? "");
    const [amountInput, setAmountInput] = useState(initialValues ? formatAmountInputFromNumber(initialValues.amount) : "");
    // Sem "salvar e continuar": o onSubmit da página grava sobre o planejamento de quando o modal abriu.
    const { submitting, error, setError, run } = useRegistrySubmit(() => {});

    const selectedTone = selectedKind === "income" ? "income" : "expense";
    const isInstallment = selectedKind === "installment_expense";
    const installmentCount = Number(installmentCountInput);
    const amountCents = Number(extractCurrencyDigits(amountInput) || "0");

    useEffect(() => {
        setSelectedKind(resolveInitialKind(tone, initialValues));
        setInstallmentCountInput(String(initialValues?.installmentCount ?? DEFAULT_INSTALLMENT_COUNT_INPUT));
        setSelectedMonthKey(initialValues?.monthKey ?? monthKey);
        setDescription(initialValues?.description ?? "");
        setAmountInput(initialValues ? formatAmountInputFromNumber(initialValues.amount) : "");
        setError("");
    }, [initialValues, monthKey, tone, setError]);

    const handleSubmit = () => {
        if (amountCents === 0) {
            setError("Informe um valor para salvar a simulação.");
            return;
        }

        if (!selectedMonthKey.trim()) {
            setError("Selecione um mês válido.");
            return;
        }

        if (isInstallment && !(Number.isInteger(installmentCount) && installmentCount >= 2 && amountCents >= installmentCount)) {
            setError("Informe pelo menos 2 parcelas, cada uma com valor de pelo menos R$ 0,01.");
            return;
        }

        void run(async () => {
            await onSubmit({
                description,
                amountInput,
                monthKey: selectedMonthKey,
                tone: selectedTone,
                installmentCount: isInstallment ? installmentCount : null,
            });
        });
    };

    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <RegistryModal
                title={title}
                error={error}
                submitting={submitting}
                onSubmit={handleSubmit}
                preview={<PlanningSimulationPreview tone={selectedTone} amount={amountCents / 100} monthKey={selectedMonthKey} installmentCount={isInstallment ? installmentCount : null} />}
            >
                <SegmentedControl ariaLabel="Tipo" variant="compact" className="shrink-0 self-start" options={KIND_OPTIONS} value={selectedKind} onChange={setSelectedKind} disabled={submitting} />

                <div className="shrink-0 border-b border-white/[0.08] pb-3 transition-colors focus-within:border-accent/60">
                    <p className="mb-1.5 text-xs text-white/55">{isInstallment ? "Valor total" : "Valor"}</p>
                    <SheetAmount autoFocus label={isInstallment ? "Valor total" : "Valor"} value={amountInput} onChange={(value) => setAmountInput(formatCurrencyFromDigits(extractCurrencyDigits(value)))} disabled={submitting} />
                </div>

                <div className="shrink-0">
                    <SheetGroup title="Na projeção">
                        <SheetRow label={isInstallment ? "1ª parcela" : "Mês"}>
                            <PlanningMonthField bare label={isInstallment ? "Mês da 1ª parcela" : "Mês"} value={selectedMonthKey} onChange={setSelectedMonthKey} />
                        </SheetRow>
                        {isInstallment ? (
                            <SheetRow label="Parcelas">
                                <input
                                    aria-label="Quantidade de parcelas"
                                    className="field-embedded-input min-h-12 w-full border-0 bg-transparent text-sm tabular-nums text-white outline-none"
                                    type="number"
                                    inputMode="numeric"
                                    min={2}
                                    step={1}
                                    value={installmentCountInput}
                                    onChange={(event) => setInstallmentCountInput(event.target.value)}
                                    disabled={submitting}
                                />
                            </SheetRow>
                        ) : null}
                        <SheetRow label="Descrição">
                            <input
                                aria-label="Descrição"
                                className="field-embedded-input min-h-12 w-full border-0 bg-transparent text-sm text-white outline-none placeholder:text-white/35"
                                placeholder={selectedTone === "income" ? "Receita simulada" : "Gasto simulado"}
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                disabled={submitting}
                            />
                        </SheetRow>
                    </SheetGroup>
                </div>
            </RegistryModal>
        </ModalStructure>
    );
}
