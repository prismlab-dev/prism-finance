import { PlanningAmount } from "./PlanningAmount";
import type { PlanningBoardTable } from "./planningBoard";
import type { PlanningTableId } from "./planningTables";

interface PlanningMonthSummaryProps {
    start: number;
    income: number;
    outflow: number;
    end: number;
    tables: PlanningBoardTable[];
}

/** Texto escuro no tom da própria faixa. */
const VALUE_CLASS_NAMES: Record<PlanningTableId, string> = {
    income: "text-emerald-950",
    expense: "text-red-950",
    invoice: "text-violet-950",
    budgets: "text-amber-950",
    goals: "text-pink-950",
    simulations: "text-teal-950",
    transfers: "text-sky-950",
};

function Figure({ label, value, className = "text-white" }: { label: string; value: number; className?: string }) {
    return (
        <div className="flex flex-col gap-1">
            <span className="text-xs text-white/55">{label}</span>
            <PlanningAmount value={value} className={`text-2xl font-semibold leading-tight ${className}`} />
        </div>
    );
}

function Bar({ label, tables, max }: { label: string; tables: PlanningBoardTable[]; max: number }) {
    return (
        <div role="group" aria-label={label} className="flex h-7 gap-0.5 overflow-hidden rounded-lg bg-surface">
            {tables.map((table) =>
                table.ignored || table.total <= 0 ? null : (
                    // O valor só aparece se couber; a legenda tem todos.
                    <span key={table.id} className={`@container min-w-1 ${table.colorClassName}`} style={{ width: `${(table.total / max) * 100}%` }} title={table.title}>
                        <span className={`hidden h-full items-center pl-2.5 text-xs font-medium @[6.5rem]:flex ${VALUE_CLASS_NAMES[table.id]}`}>
                            <PlanningAmount value={table.total} />
                        </span>
                    </span>
                ),
            )}
        </div>
    );
}

/** A conta do mês: saldo inicial + receitas − gastos = saldo final. */
export function PlanningMonthSummary({ start, income, outflow, end, tables }: PlanningMonthSummaryProps) {
    // As transferências entram nas duas barras, cada ponta na sua.
    const incomes = tables.flatMap((table) => (table.id === "income" ? [table] : table.flow ? [{ ...table, total: table.flow.in }] : []));
    const spending = tables.flatMap((table) => (table.id === "income" ? [] : [table.flow ? { ...table, total: table.flow.out } : table]));
    const spent = spending.reduce((sum, table) => sum + (table.ignored ? 0 : Math.max(0, table.total)), 0);
    const max = Math.max(income, outflow, spent, 1);
    const balance = income - outflow;

    return (
        <section aria-label="Visão geral do mês" className="flex flex-col gap-5 pb-2">
            <div className="flex flex-wrap items-start gap-x-7 gap-y-3">
                <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex flex-wrap items-start gap-x-7 gap-y-3">
                        <Figure label="Saldo inicial" value={start} />
                        <span className="pt-5 text-xl text-white/35" aria-hidden>+</span>
                        <Figure label="Receitas" value={income} className="text-emerald-300" />
                        <span className="pt-5 text-xl text-white/35" aria-hidden>−</span>
                        <Figure label="Gastos" value={outflow} />
                    </div>
                    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-white/55">
                        {tables.map((table) => (
                            <li key={table.id} className={`flex items-center gap-1.5 whitespace-nowrap ${table.ignored ? "line-through opacity-50" : ""}`}>
                                <span className={`h-2 w-2 rounded-full ${table.colorClassName}`} aria-hidden />
                                {table.title}
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="ml-auto flex flex-col items-end gap-1">
                    <span className="text-xs text-white/55">Saldo final</span>
                    <PlanningAmount value={end} className={`text-3xl font-semibold leading-tight ${end < 0 ? "text-red-300" : "text-white"}`} />
                    <span className="text-xs text-white/55">
                        balanço <PlanningAmount value={balance} signed className={`font-semibold ${balance < 0 ? "text-red-300" : "text-emerald-300"}`} />
                    </span>
                </div>
            </div>
            <div className="flex flex-col gap-1.5">
                <Bar label="Receitas" tables={incomes} max={max} />
                <Bar label="Gastos" tables={spending} max={max} />
            </div>
        </section>
    );
}
