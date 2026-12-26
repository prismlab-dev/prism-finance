import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReportPeriod } from "../../../context/FinanceContext";
import { PLANNING_CONTROL_TRIGGER_CLASS } from "./PlanningControlGroup";
import { getCurrentMonthKey, padMonthPart, parseMonthKey } from "../../../lib/monthKey";
import { IconButton } from "../../ui/IconButton";
import { Surface } from "../../ui/Surface";

interface PlanningReportPeriodSelectorProps {
    period: ReportPeriod;
    onPeriodChange: (period: ReportPeriod) => void;
    align?: "start" | "end";
}

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" });

function formatMonth(monthKey: string): string {
    const parsedMonth = parseMonthKey(monthKey);
    if (!parsedMonth) {
        return monthKey;
    }

    return monthFormatter.format(new Date(parsedMonth.year, parsedMonth.monthIndex, 1)).replace(".", "");
}

function formatPeriod(period: ReportPeriod): string {
    return period.startMonth === period.endMonth ? formatMonth(period.startMonth) : `${formatMonth(period.startMonth)} - ${formatMonth(period.endMonth)}`;
}

export function PlanningReportPeriodSelector({ period, onPeriodChange, align = "end" }: PlanningReportPeriodSelectorProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [selectionStart, setSelectionStart] = useState<string | null>(null);
    const [pickerYear, setPickerYear] = useState(() => parseMonthKey(period.endMonth)?.year ?? new Date().getFullYear());
    const pickerRef = useRef<HTMLDivElement | null>(null);
    const currentMonth = getCurrentMonthKey();
    const periodLabel = useMemo(() => formatPeriod(period), [period]);

    useEffect(() => {
        if (!isOpen) {
            setSelectionStart(null);
            setPickerYear(parseMonthKey(period.endMonth)?.year ?? new Date().getFullYear());
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (!pickerRef.current?.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsOpen(false);
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        window.addEventListener("keydown", handleEscape);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            window.removeEventListener("keydown", handleEscape);
        };
    }, [isOpen, period.endMonth]);

    const selectMonth = (monthKey: string) => {
        if (!selectionStart) {
            setSelectionStart(monthKey);
            return;
        }

        onPeriodChange(selectionStart <= monthKey ? { startMonth: selectionStart, endMonth: monthKey } : { startMonth: monthKey, endMonth: selectionStart });
        setIsOpen(false);
    };

    return (
        <div ref={pickerRef} className="relative inline-flex items-center gap-1">
            <button
                type="button"
                onClick={() => setIsOpen((current) => !current)}
                className={`${PLANNING_CONTROL_TRIGGER_CLASS} min-w-[220px] gap-2`}
                aria-expanded={isOpen}
                aria-haspopup="dialog"
                aria-label="Selecionar período dos relatórios"
            >
                <CalendarRange size={15} />
                <span className="truncate text-sm text-white/85">{periodLabel}</span>
            </button>

            {isOpen ? (
                <Surface variant="glass" className={`absolute top-[calc(100%+0.5rem)] z-40 w-[300px] max-w-[calc(100vw-1.5rem)] overflow-hidden p-3 ${align === "start" ? "left-0" : "right-0"}`}>
                    <div className="flex items-center justify-between gap-2">
                        <IconButton variant="outline" size="md" type="button" onClick={() => setPickerYear((current) => current - 1)} aria-label="Ano anterior">
                            <ChevronLeft size={15} />
                        </IconButton>
                        <div className="text-center">
                            <p className="text-sm font-semibold tracking-[0.12em] text-white/85">{pickerYear}</p>
                            <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-white/42">{selectionStart ? "Selecione o mês final" : "Selecione o mês inicial"}</p>
                        </div>
                        <IconButton variant="outline" size="md" type="button" onClick={() => setPickerYear((current) => current + 1)} disabled={pickerYear >= new Date().getFullYear()} aria-label="Próximo ano">
                            <ChevronRight size={15} />
                        </IconButton>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                        {MONTHS.map((monthLabel, monthIndex) => {
                            const monthKey = `${pickerYear}-${padMonthPart(monthIndex + 1)}`;
                            const isFuture = monthKey > currentMonth;
                            const isBoundary = monthKey === period.startMonth || monthKey === period.endMonth;
                            const isInRange = monthKey >= period.startMonth && monthKey <= period.endMonth;
                            const isSelectionStart = monthKey === selectionStart;

                            return (
                                <button
                                    key={monthKey}
                                    type="button"
                                    onClick={() => selectMonth(monthKey)}
                                    disabled={isFuture}
                                    aria-pressed={isBoundary || isSelectionStart}
                                    className={`rounded-xl border px-2 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-25 ${
                                        isSelectionStart
                                            ? "border-amber-300/60 bg-amber-500/20 text-amber-50"
                                            : isBoundary
                                              ? "border-sky-300/55 bg-sky-500/20 text-sky-50"
                                              : isInRange
                                                ? "border-sky-400/20 bg-sky-500/10 text-sky-100"
                                                : "border-white/[0.1] bg-white/[0.02] text-white/75 hover:border-white/[0.25] hover:bg-white/[0.08]"
                                    }`}
                                >
                                    {monthLabel}
                                </button>
                            );
                        })}
                    </div>
                </Surface>
            ) : null}
        </div>
    );
}
