import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { formatLocalDateInput, getLocalDateFromOffset, parseDateOnlyToLocalDate } from "../../lib/localDate";
import { AnchoredOverlay } from "./AnchoredOverlay";
import { FIELD_LABEL_CLASS } from "./transactionForm.constants";
import { TransactionFieldIcon } from "./TransactionFieldIcon";
import { IconButton } from "../ui/IconButton";
import { capitalizeLabel } from "../../lib/primitives";

const DATE_MONTH_NAME_FORMATTER = new Intl.DateTimeFormat("pt-BR", { month: "long" });
const DATE_DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const DATE_VALUE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
});
const DATE_WEEKDAY_LABELS = [
    { short: "S", full: "Segunda" },
    { short: "T", full: "Terça" },
    { short: "Q", full: "Quarta" },
    { short: "Q", full: "Quinta" },
    { short: "S", full: "Sexta" },
    { short: "S", full: "Sábado" },
    { short: "D", full: "Domingo" },
];
const KEY_DAY_OFFSETS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function formatDayMonth(value: string) {
    const [, month, day] = value.split("-");
    return `${day}/${month}`;
}

function shiftDate(value: string, days: number, months = 0) {
    const date = parseDateOnlyToLocalDate(value) ?? new Date();
    return formatLocalDateInput(new Date(date.getFullYear(), date.getMonth() + months, date.getDate() + days));
}

const DEFAULT_SHORTCUTS: DateFieldShortcut[] = [
    { label: "Hoje", offsetInDays: 0 },
    { label: "Ontem", offsetInDays: -1 },
];

export interface DateFieldShortcut {
    label: string;
    offsetInDays: number;
}

interface DateFieldProps {
    value: string;
    onChange: (value: string) => void;
    onOffset?: (offsetInDays: number) => void;
    shortcuts?: DateFieldShortcut[];
    label?: string;
    /** Sem obrigatoriedade, o rodapé ganha "Limpar". */
    required?: boolean;
    /** Limites opcionais, inclusivos, no formato YYYY-MM-DD. */
    min?: string;
    max?: string;
    disabled?: boolean;
    className?: string;
    labelClassName?: string;
    hideLabel?: boolean;
    /** Substitui a classe do gatilho (ex.: pílula no modal de transação). */
    triggerClassName?: string;
    /** Rótulo sem ícone nem seta ("Hoje, 12 de dezembro"), para chips. */
    chip?: boolean;
    /** Prefixo do rótulo curto, ex.: "Compra em". */
    chipPrefix?: string;
    /** Substitui o texto do gatilho quando há data (ex.: "Hoje, 26/12/2026"). */
    formatValue?: (value: string) => string;
}

export function DateField({
    value,
    onChange,
    onOffset,
    shortcuts = DEFAULT_SHORTCUTS,
    label = "Data",
    required = true,
    min,
    max,
    disabled = false,
    className = "",
    labelClassName = FIELD_LABEL_CLASS,
    hideLabel = false,
    chip = false,
    chipPrefix,
    formatValue,
    triggerClassName ="flex h-[50px] w-full items-center justify-between rounded-xl border border-white/[0.1] bg-black/35 px-3 text-left text-sm text-white transition-colors hover:border-white/[0.2] focus-visible:border-white/[0.26] focus-visible:outline-none",
}: DateFieldProps) {
    const todayValue = getLocalDateFromOffset(0);
    const yesterdayValue = getLocalDateFromOffset(-1);
    const selectedDate = useMemo(() => parseDateOnlyToLocalDate(value), [value]);
    const [isOpen, setIsOpen] = useState(false);
    const [visibleMonth, setVisibleMonth] = useState(() => {
        const referenceDate = parseDateOnlyToLocalDate(value) ?? new Date();
        return new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
    });
    const containerRef = useRef<HTMLDivElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const overlayRef = useRef<HTMLDivElement | null>(null);
    const gridRef = useRef<HTMLDivElement | null>(null);
    const [focusedValue, setFocusedValue] = useState(() => value || todayValue);
    const isOutsideLimits = (dateValue: string) => Boolean((min && dateValue < min) || (max && dateValue > max));

    const dateShortcuts = useMemo(
        () =>
            shortcuts.map((shortcut) => ({
                ...shortcut,
                value: getLocalDateFromOffset(shortcut.offsetInDays),
                isOutOfRange: Boolean((min && getLocalDateFromOffset(shortcut.offsetInDays) < min) || (max && getLocalDateFromOffset(shortcut.offsetInDays) > max)),
            })),
        [max, min, shortcuts],
    );

    const displayValue = useMemo(() => {
        if (chip) {
            if (!selectedDate) return "Sem data";
            const sameYear = selectedDate.getFullYear() === new Date().getFullYear();
            const short = selectedDate.toLocaleDateString("pt-BR", sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
            if (chipPrefix) return `${chipPrefix} ${short}`;
            return value === todayValue ? `Hoje, ${short}` : value === yesterdayValue ? `Ontem, ${short}` : short;
        }
        if (!selectedDate) {
            return "Selecione uma data";
        }

        const formattedDate = capitalizeLabel(DATE_VALUE_FORMATTER.format(selectedDate));
        if (value === todayValue) {
            return `Hoje, ${formattedDate}`;
        }

        if (value === yesterdayValue) {
            return `Ontem, ${formattedDate}`;
        }

        return formattedDate;
    }, [chip, chipPrefix, selectedDate, todayValue, value, yesterdayValue]);

    useEffect(() => {
        if (!selectedDate) {
            return;
        }

        setVisibleMonth((currentMonth) => {
            if (currentMonth.getFullYear() === selectedDate.getFullYear() && currentMonth.getMonth() === selectedDate.getMonth()) {
                return currentMonth;
            }

            return new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        });
    }, [selectedDate]);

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

    useEffect(() => {
        if (disabled) {
            setIsOpen(false);
        }
    }, [disabled]);

    const monthName = capitalizeLabel(DATE_MONTH_NAME_FORMATTER.format(visibleMonth));
    const visibleMonthStart = formatLocalDateInput(visibleMonth);
    const visibleMonthEnd = formatLocalDateInput(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0));
    const canGoPrevious = !min || min < visibleMonthStart;
    const canGoNext = !max || max > visibleMonthEnd;
    const showBackToSelected = Boolean(value && selectedDate && (value < visibleMonthStart || value > visibleMonthEnd));
    const limitNote = min && max ? `${formatDayMonth(min)} a ${formatDayMonth(max)}` : max ? (max === todayValue ? "Até hoje" : `Até ${formatDayMonth(max)}`) : min ? `A partir de ${formatDayMonth(min)}` : null;

    const calendarDays = useMemo(() => {
        const year = visibleMonth.getFullYear();
        const month = visibleMonth.getMonth();
        const firstWeekdayIndex = (new Date(year, month, 1).getDay() + 6) % 7;

        return Array.from({ length: 42 }, (_, index) => {
            const date = new Date(year, month, index - firstWeekdayIndex + 1);
            const dateValue = formatLocalDateInput(date);

            return {
                id: dateValue,
                value: dateValue,
                dayNumber: date.getDate(),
                label: DATE_DAY_LABEL_FORMATTER.format(date),
                isCurrentMonth: date.getMonth() === month,
                isToday: dateValue === todayValue,
            };
        });
    }, [todayValue, visibleMonth]);

    // Ao abrir, o foco vai para o dia escolhido (ou hoje) para a navegação por teclado.
    useEffect(() => {
        if (!isOpen) return;
        const start = value || todayValue;
        setFocusedValue(start);
        const date = parseDateOnlyToLocalDate(start);
        if (date) setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
        requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${start}"]`)?.focus());
        // eslint-disable-next-line react-hooks/exhaustive-deps -- só no momento de abrir
    }, [isOpen]);

    const moveVisibleMonth = (months: number) => setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + months, 1));

    const showSelectedMonth = () => {
        if (selectedDate) setVisibleMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    };

    const selectDate = (dateValue: string) => {
        onChange(dateValue);
        setIsOpen(false);
        triggerRef.current?.focus();
    };

    const handleGridKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        const dayOffset = KEY_DAY_OFFSETS[event.key];
        const monthOffset = event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0;
        if (dayOffset === undefined && !monthOffset) return;
        event.preventDefault();

        const next = shiftDate(focusedValue, dayOffset ?? 0, monthOffset);
        if (isOutsideLimits(next)) return;
        const nextDate = parseDateOnlyToLocalDate(next);
        if (nextDate) setVisibleMonth(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1));
        setFocusedValue(next);
        requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus());
    };

    const handleShortcutSelect = (shortcut: { offsetInDays: number; value: string }) => {
        if (onOffset) {
            onOffset(shortcut.offsetInDays);
        } else {
            onChange(shortcut.value);
        }
        setIsOpen(false);
    };

    return (
        <div ref={containerRef} className={`relative flex flex-col ${hideLabel ? "" : "gap-1.5"} ${className}`.trim()}>
            {!hideLabel && <span className={labelClassName}>{label}</span>}
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setIsOpen((current) => !current)}
                className={`${triggerClassName} disabled:cursor-not-allowed disabled:opacity-60`}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={hideLabel ? label : undefined}
                disabled={disabled}
            >
                <span className="flex min-w-0 items-center gap-2">
                    {chip ? null : <TransactionFieldIcon icon={CalendarDays} className="text-emerald-200/85" />}
                    <span className="truncate">{formatValue && selectedDate ? formatValue(value) : displayValue}</span>
                </span>
                {chip ? null : <ChevronDown size={15} className={`shrink-0 text-white/65 transition-transform ${isOpen ? "rotate-180" : ""}`} />}
            </button>

            <AnchoredOverlay anchorRef={triggerRef} overlayRef={overlayRef} isOpen={isOpen && !disabled} preferredMaxHeight={430} overlayWidth={304} surface="solid" className="p-3.5">
                <div className="mb-2.5 flex items-center gap-1">
                    <span className="flex-1 text-[15px] font-medium text-white" aria-live="polite">
                        {monthName} <span className="font-normal text-white/55">{visibleMonth.getFullYear()}</span>
                    </span>
                    <IconButton variant="ghost" size="sm" shape="square" type="button" onClick={() => moveVisibleMonth(-1)} disabled={!canGoPrevious} aria-label="Mês anterior">
                        <ChevronLeft size={18} />
                    </IconButton>
                    <IconButton variant="ghost" size="sm" shape="square" type="button" onClick={() => moveVisibleMonth(1)} disabled={!canGoNext} aria-label="Próximo mês">
                        <ChevronRight size={18} />
                    </IconButton>
                </div>

                <div className="grid grid-cols-7 gap-0.5" role="presentation">
                    {DATE_WEEKDAY_LABELS.map((weekday) => (
                        <abbr key={weekday.full} title={weekday.full} className="pb-1 text-center text-[11px] text-white/40 no-underline">
                            {weekday.short}
                        </abbr>
                    ))}
                </div>

                <div ref={gridRef} className="grid grid-cols-7 gap-0.5" onKeyDown={handleGridKeyDown}>
                    {calendarDays.map((day) => {
                        const isSelected = value === day.value;
                        const isOutOfRange = isOutsideLimits(day.value);
                        const stateClass = isOutOfRange
                            ? "cursor-not-allowed text-white/15"
                            : isSelected
                              ? "bg-accent/12 text-accent-bright font-semibold ring-1 ring-inset ring-accent/40"
                              : day.isToday
                                ? "text-accent font-semibold hover:bg-white/[0.06]"
                                : day.isCurrentMonth
                                  ? "text-white/85 hover:bg-white/[0.06]"
                                  : "text-white/30 hover:bg-white/[0.04]";
                        return (
                            <button
                                key={day.id}
                                type="button"
                                data-date={day.value}
                                tabIndex={day.value === focusedValue ? 0 : -1}
                                disabled={isOutOfRange}
                                aria-pressed={isSelected}
                                aria-current={day.isToday ? "date" : undefined}
                                aria-label={day.label}
                                onClick={() => selectDate(day.value)}
                                className={`inline-flex h-9 items-center justify-center rounded-lg font-mono text-[13px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent max-sm:h-10 ${stateClass}`}
                            >
                                {day.dayNumber}
                            </button>
                        );
                    })}
                </div>

                {(dateShortcuts.length > 0 || !required || limitNote || showBackToSelected) && (
                    <div className="mt-2.5 flex min-h-[39px] flex-wrap items-center gap-1.5 border-t border-white/[0.08] pt-2.5">
                        {dateShortcuts.map((shortcut) => {
                            const isActive = value === shortcut.value;
                            return (
                                <button
                                    key={shortcut.label}
                                    type="button"
                                    onClick={() => handleShortcutSelect(shortcut)}
                                    disabled={shortcut.isOutOfRange}
                                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-35 ${
                                        isActive ? "border-accent/40 bg-accent/12 text-accent-bright" : "border-transparent bg-white/[0.06] text-white/80 hover:bg-white/[0.1]"
                                    }`}
                                >
                                    {shortcut.label}
                                </button>
                            );
                        })}
                        {!required && value && (
                            <button type="button" onClick={() => selectDate("")} className="rounded-full border border-transparent bg-white/[0.06] px-2.5 py-1 text-xs text-white/80 transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent">
                                Limpar
                            </button>
                        )}
                        {showBackToSelected ? (
                            <button type="button" onClick={showSelectedMonth} className="ml-auto text-xs text-accent-bright hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent">
                                Voltar para {formatDayMonth(value)}
                            </button>
                        ) : (
                            limitNote && <span className="ml-auto text-xs text-white/40">{limitNote}</span>
                        )}
                    </div>
                )}
            </AnchoredOverlay>
        </div>
    );
}
