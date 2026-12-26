import { useEffect, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentMonthKey, padMonthPart } from "../../lib/monthKey";
import { IconButton } from "../ui/IconButton";

interface MonthGridPanelProps {
    selectedMonth: string;
    onMonthChange: (monthKey: string) => void;
    // Atalho do rodape: por padrao vai para o mes atual; a pagina de faturas passa a fatura atual.
    shortcutMonth?: string;
    shortcutLabel?: string;
}

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function parseYear(monthKey: string): number | null {
    const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
    if (!match) {
        return null;
    }

    const month = Number(match[2]);
    if (month < 1 || month > 12) {
        return null;
    }

    return Number(match[1]);
}

/**
 * Conteudo do seletor de mes: navegacao de ano, grade com os 12 meses e atalho
 * para o mes atual. Usado dentro dos popovers de mes (filtros e overview).
 */
export function MonthGridPanel({ selectedMonth, onMonthChange, shortcutMonth, shortcutLabel = "Ir para o mês atual" }: MonthGridPanelProps) {
    const [pickerYear, setPickerYear] = useState(() => parseYear(selectedMonth) ?? new Date().getFullYear());

    useEffect(() => {
        const year = parseYear(selectedMonth);
        if (year !== null) {
            setPickerYear(year);
        }
    }, [selectedMonth]);

    const currentMonthKey = getCurrentMonthKey();
    return (
        <div className="relative">
            <div className="flex items-center justify-between">
                <IconButton variant="outline" size="sm" shape="square" type="button" onClick={() => setPickerYear((current) => current - 1)} aria-label="Ano anterior" title="Ano anterior">
                    <ChevronLeft size={20} />
                </IconButton>
                <span className="text-sm font-medium tabular-nums text-white/90">{pickerYear}</span>
                <IconButton variant="outline" size="sm" shape="square" type="button" onClick={() => setPickerYear((current) => current + 1)} aria-label="Próximo ano" title="Próximo ano">
                    <ChevronRight size={20} />
                </IconButton>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1">
                {MONTHS.map((monthLabel, monthIndex) => {
                    const monthKey = `${pickerYear}-${padMonthPart(monthIndex + 1)}`;
                    const isSelected = monthKey === selectedMonth;
                    const isCurrent = monthKey === currentMonthKey;

                    return (
                        <button
                            key={monthLabel}
                            type="button"
                            onClick={() => onMonthChange(monthKey)}
                            aria-pressed={isSelected}
                            aria-current={isCurrent ? "date" : undefined}
                            className={`relative inline-flex h-8 items-center justify-center rounded-lg border text-xs transition-colors ${
                                isSelected
                                    ? "border-emerald-400/45 bg-emerald-500/22 text-emerald-100"
                                    : isCurrent
                                      ? "border-emerald-300/0 bg-emerald-600/10 text-emerald-100 hover:border-emerald-300/50"
                                      : "border-transparent text-white/82 hover:border-white/[0.15] hover:bg-white/[0.06]"
                            }`}
                        >
                            {monthLabel}
                        </button>
                    );
                })}
            </div>

            <button
                type="button"
                onClick={() => onMonthChange(shortcutMonth ?? currentMonthKey)}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.15] bg-white/[0.03] py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.08]"
            >
                <CalendarCheck size={13} />
                {shortcutLabel}
            </button>
        </div>
    );
}
