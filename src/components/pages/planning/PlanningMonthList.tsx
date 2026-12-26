import { useEffect, useRef } from "react";
import { PlanningAmount } from "./PlanningAmount";
import { getPlanningMonthLevel, type PlanningMonthLevel } from "./planningMonthLevel";

export interface PlanningMonthListItem {
    monthKey: string;
    name: string;
    year: string;
    period: "past" | "current" | "future";
    start: number;
    income: number;
    outflow: number;
    balance: number;
    end: number;
}

interface PlanningMonthListProps {
    months: PlanningMonthListItem[];
    selectedMonthKey: string | null;
    onSelect: (monthKey: string) => void;
}

const PERIOD_LABELS = { past: "Já passaram", current: "Mês atual", future: "Próximos" };

const LEVEL_CLASS_NAMES: Record<PlanningMonthLevel, string> = {
    ok: "text-white",
    warn: "text-amber-300",
    risk: "text-orange-400",
    bad: "text-red-400",
};

function Pill({ label, value, className }: { label: string; value: number; className: string }) {
    return (
        <span className={`rounded-full px-1.5 py-0.5 ${className}`}>
            <span className="sr-only">{label} </span>
            <PlanningAmount value={value} format="whole" />
        </span>
    );
}

export function PlanningMonthList({ months, selectedMonthKey, onSelect }: PlanningMonthListProps) {
    const listRef = useRef<HTMLUListElement>(null);

    // Mantém o mês aberto à vista quando ele é trocado pelo seletor; rola só a lista, nunca a página.
    useEffect(() => {
        const list = listRef.current;
        const row = list?.querySelector('[aria-current="true"]');
        if (!list || !row) return;
        const box = list.getBoundingClientRect();
        const item = row.getBoundingClientRect();
        if (item.top < box.top) list.scrollTop -= box.top - item.top;
        else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
    }, [selectedMonthKey, months.length]);

    return (
        <nav aria-label="Meses" className="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
            <div className="flex justify-between gap-3 pl-2.5 pr-5 pt-1 text-[11px] text-white/55" aria-hidden>
                <span>inicial + entradas − saídas</span>
                <span>saldo final e balanço</span>
            </div>
            <ul ref={listRef} className="ghost-scrollbar relative mt-1 max-h-80 overflow-y-auto pr-3 xl:max-h-none xl:min-h-0 xl:flex-1">
                {months.map((month, index) => {
                    const selected = month.monthKey === selectedMonthKey;
                    const past = month.period === "past";
                    const level = getPlanningMonthLevel(month.end, month.outflow);

                    return (
                        <li key={month.monthKey} className="py-px">
                            {month.period !== months[index - 1]?.period ? (
                                <p className="flex items-center gap-2.5 px-2.5 pb-1.5 pt-4 text-xs font-semibold text-white/55 after:h-px after:flex-1 after:bg-white/[0.08]">{PERIOD_LABELS[month.period]}</p>
                            ) : null}
                            <button
                                type="button"
                                onClick={() => onSelect(month.monthKey)}
                                aria-current={selected ? "true" : undefined}
                                className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
                                    selected ? "bg-raised" : "hover:bg-raised"
                                }`}
                            >
                                <span className={`flex items-center gap-2 text-sm font-semibold ${past ? "text-white/55" : "text-white"}`}>
                                    {month.name}
                                    {month.year !== months[index - 1]?.year && index > 0 ? <span className="text-[11px] font-normal text-white/40">{month.year}</span> : null}
                                    {month.period === "current" ? <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold leading-4 text-canvas">atual</span> : null}
                                </span>
                                <span className={`justify-self-end text-sm font-bold ${LEVEL_CLASS_NAMES[level]} ${past ? "opacity-60" : ""}`}>
                                    <span className="sr-only">Saldo final </span>
                                    <PlanningAmount value={month.end} />
                                </span>
                                <span className={`flex flex-wrap items-center gap-x-[3px] gap-y-1 text-[10.5px] text-white/35 ${past ? "opacity-50" : ""}`}>
                                    <Pill label="Saldo inicial" value={month.start} className="bg-white/[0.07] text-white/65" />
                                    <span aria-hidden>+</span>
                                    <Pill label="Entradas" value={month.income} className="bg-emerald-400/[0.14] text-emerald-300" />
                                    <span aria-hidden>−</span>
                                    <Pill label="Saídas" value={month.outflow} className="bg-red-400/[0.14] text-red-300" />
                                </span>
                                <span className={`justify-self-end text-[11px] ${month.balance < 0 ? "text-red-400" : "text-emerald-300"} ${past ? "opacity-60" : ""}`}>
                                    <span className="sr-only">Balanço </span>
                                    <PlanningAmount value={month.balance} format="whole" signed />
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
