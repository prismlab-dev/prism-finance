import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { formatReportCurrency } from "../planning/planningReportFormatting";
import type { BudgetDistribution, DistributionItem } from "./budgetDistribution";

interface BudgetsDistributionViewProps {
    distribution: BudgetDistribution;
    onCreate: () => void;
}

const LEFTOVER_ID = "leftover";

/** Rosca do mês: uma fatia por despesa mais a sobra da receita; o arco de fora é o orçado (usado e não usado). */
export function BudgetsDistributionView({ distribution, onCreate }: BudgetsDistributionViewProps) {
    const { covered, outside, coveredTotal, outsideTotal, income, unused, hasBudgets } = distribution;
    const [activeId, setActiveId] = useState<string | null>(null);
    const items = [...covered, ...outside];
    const total = coveredTotal + outsideTotal;

    if (items.length === 0) {
        return (
            <EmptyState variant="soft" size="md">
                Nenhuma despesa neste mês
            </EmptyState>
        );
    }

    const percent = Math.round((coveredTotal / total) * 100);
    const balance = income - total;
    const leftover = income > 0 ? Math.max(0, balance) : 0;
    const slices: DistributionItem[] = leftover > 0
        ? [...items, { id: LEFTOVER_ID, name: "Sobra da receita", detail: "Ainda não gasto", value: leftover, color: "color-mix(in oklab, var(--color-emerald-400) 35%, transparent)", isForecast: false, isExceeded: false }]
        : items;
    const active = slices.find((item) => item.id === activeId);
    const overBudgeted = income > 0 ? unused - leftover : 0;

    return (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <section className="flex flex-col items-center gap-4 rounded-2xl border border-white/[0.08] bg-surface p-5 lg:sticky lg:top-4 lg:w-[26rem] lg:shrink-0">
                <Donut items={slices} total={total + leftover} coveredTotal={coveredTotal} unused={unused} percent={percent} activeId={active?.id ?? null} onActivate={setActiveId}>
                    <p className="spline-sans-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">{active ? formatReportCurrency(active.value) : `${percent}%`}</p>
                    <p className="line-clamp-2 text-sm text-white/55">{active ? active.name : "das despesas em orçamento"}</p>
                    <p className="mt-2 text-xs text-white/45">{active ? active.detail : `${items.length} ${items.length === 1 ? "despesa" : "despesas"}`}</p>
                </Donut>
                <p className="flex items-center gap-2 self-start text-xs text-white/55">
                    <span className="h-1 w-5 shrink-0 rounded-full bg-accent" />
                    Arco de fora: o orçado. Forte é o usado, apagado é o que ainda não foi.
                </p>
                <dl className="flex w-full flex-col gap-2 border-t border-white/[0.07] pt-4 text-sm">
                    <Total label="Receita do mês" value={income > 0 ? formatReportCurrency(income) : "Sem receita"} />
                    <Total label="Despesas" value={formatReportCurrency(total)} />
                    {income > 0 ? (
                        <Total label={balance < 0 ? "Falta para cobrir" : "Sobra da receita"} value={formatReportCurrency(Math.abs(balance))} className={balance < 0 ? "text-red-300" : "text-white"} />
                    ) : null}
                    {hasBudgets ? <Total label="Orçado e não usado" value={formatReportCurrency(unused)} /> : null}
                </dl>
                {overBudgeted >= 0.01 ? (
                    <p className="self-start text-xs text-amber-300">Os orçamentos ainda permitem {formatReportCurrency(overBudgeted)} além do que sobra da receita.</p>
                ) : null}
            </section>

            <section className="grid min-w-0 flex-1 content-start gap-x-8 gap-y-6 rounded-2xl border border-white/[0.08] bg-surface p-5 md:grid-cols-2">
                <List
                    title="Em orçamento"
                    items={covered}
                    total={coveredTotal}
                    activeId={activeId}
                    onActivate={setActiveId}
                    empty={hasBudgets ? "Nenhuma despesa deste mês entra num orçamento." : "Você ainda não tem orçamentos."}
                >
                    {!hasBudgets ? <CreateButton onCreate={onCreate} /> : null}
                </List>
                <List title="Fora de orçamento" items={outside} total={outsideTotal} activeId={activeId} onActivate={setActiveId} empty="Tudo que você gastou tem orçamento.">
                    {hasBudgets && outside.length > 0 ? <CreateButton onCreate={onCreate} /> : null}
                </List>
            </section>
        </div>
    );
}

function CreateButton({ onCreate }: { onCreate: () => void }) {
    return (
        <Button variant="secondary" onClick={onCreate} className="mt-3 self-start">
            <Plus size={15} />
            Criar orçamento
        </Button>
    );
}

function Total({ label, value, className = "text-white" }: { label: string; value: string; className?: string }) {
    return (
        <div className="flex items-baseline justify-between gap-3">
            <dt className="text-white/55">{label}</dt>
            <dd className={`spline-sans-mono whitespace-nowrap tabular-nums ${className}`}>{value}</dd>
        </div>
    );
}

interface DonutProps {
    items: DistributionItem[];
    total: number;
    coveredTotal: number;
    unused: number;
    percent: number;
    activeId: string | null;
    onActivate: (id: string | null) => void;
    children: ReactNode;
}

function Donut({ items, total, coveredTotal, unused, percent, activeId, onActivate, children }: DonutProps) {
    const gap = items.length > 1 ? total * 0.004 : 0;
    const arcProps = (length: number, start: number) => {
        const inset = Math.min(gap, length * 0.3);
        return { cx: 220, cy: 220, fill: "none", pathLength: total, strokeDasharray: `${length - inset} ${total}`, strokeDashoffset: -start - inset / 2, transform: "rotate(-90 220 220)" };
    };
    // Termina onde o usado começa, fechando o círculo num arco só.
    const unusedLength = Math.min(unused, total - coveredTotal);
    const starts = items.map((_, index) => items.slice(0, index).reduce((sum, item) => sum + item.value, 0));

    return (
        <div className="relative aspect-square w-full max-w-[22rem]">
            <svg viewBox="0 0 440 440" className="h-full w-full" role="img" aria-label={`${percent}% das despesas do mês entram em orçamento`}>
                {items.map((item, index) => (
                    <circle
                        key={item.id}
                        {...arcProps(item.value, starts[index])}
                        r={176}
                        strokeWidth={48}
                        style={{ stroke: item.color, opacity: activeId && activeId !== item.id ? 0.25 : 1 }}
                        className="transition-opacity duration-200"
                        onMouseEnter={() => onActivate(item.id)}
                        onMouseLeave={() => onActivate(null)}
                        onClick={() => onActivate(item.id)}
                    />
                ))}
                {coveredTotal > 0 ? <circle {...arcProps(coveredTotal, 0)} r={212} strokeWidth={6} className="stroke-accent" /> : null}
                {unusedLength > 0 ? <circle {...arcProps(unusedLength, total - unusedLength)} r={212} strokeWidth={6} className="stroke-accent opacity-35" /> : null}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-16 text-center">{children}</div>
        </div>
    );
}

interface ListProps {
    title: string;
    items: DistributionItem[];
    total: number;
    empty: string;
    activeId: string | null;
    onActivate: (id: string | null) => void;
    children?: ReactNode;
}

function List({ title, items, total, empty, activeId, onActivate, children }: ListProps) {
    return (
        <div className="flex min-w-0 flex-col">
            <h2 className="flex items-baseline justify-between gap-3 border-b border-white/[0.07] pb-2 text-sm font-semibold text-white">
                {title}
                <span className="spline-sans-mono whitespace-nowrap tabular-nums">{formatReportCurrency(total)}</span>
            </h2>
            {items.length === 0 ? <p className="py-3 text-sm text-white/55">{empty}</p> : null}
            <ul className="pt-1">
                {items.map((item) => (
                    <li key={item.id}>
                        <button
                            type="button"
                            onMouseEnter={() => onActivate(item.id)}
                            onMouseLeave={() => onActivate(null)}
                            onFocus={() => onActivate(item.id)}
                            onBlur={() => onActivate(null)}
                            onClick={() => onActivate(item.id)}
                            className={`flex w-full items-center gap-3 rounded-lg px-1.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${activeId === item.id ? "bg-white/[0.05]" : ""}`}
                        >
                            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: item.color }} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm text-white">{item.name}</span>
                                <span className="block text-xs text-white/45">
                                    {item.detail}
                                    {item.isForecast ? " · prevista" : ""}
                                    {item.isExceeded ? <span className="text-red-300"> · estourado</span> : null}
                                </span>
                            </span>
                            <span className="spline-sans-mono whitespace-nowrap text-sm tabular-nums text-white">{formatReportCurrency(item.value)}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {children}
        </div>
    );
}
