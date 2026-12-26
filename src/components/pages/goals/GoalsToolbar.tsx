import { motion } from "framer-motion";
import { Banknote, Flag, Search, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { IconTextField } from "../../transactions/IconTextField";
import type { GoalSort } from "./useGoalsPage";

const SORT_OPTIONS: { value: GoalSort; label: string; icon: LucideIcon }[] = [
    { value: "price", label: "Preço", icon: Banknote },
    { value: "priority", label: "Prioridade", icon: Flag },
];

interface GoalsToolbarProps {
    searchTerm: string;
    onSearchChange: (value: string) => void;
    sort: GoalSort;
    onSortChange: (value: GoalSort) => void;
    action?: ReactNode;
}

export function GoalsToolbar({ searchTerm, onSearchChange, sort, onSortChange, action }: GoalsToolbarProps) {
    return (
        <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="min-w-0 grow basis-56">
                <IconTextField ariaLabel="Buscar metas" value={searchTerm} onChange={onSearchChange} placeholder="Buscar" icon={Search} bareIcon />
            </div>
            {/* Mesma altura e moldura da busca: a ordenação lê como parte do campo, não como um filtro solto. */}
            <div role="radiogroup" aria-label="Ordenar por" className="flex min-h-[50px] items-stretch gap-0.5 rounded-xl border border-white/[0.1] bg-black/35 p-1 text-sm">
                {SORT_OPTIONS.map(({ value, label, icon: Icon }) => {
                    const active = sort === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => onSortChange(value)}
                            className={`relative flex items-center gap-2 rounded-lg px-3.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/60 ${active ? "text-white" : "text-white/45 hover:text-white/80"}`}
                        >
                            {active ? <motion.span layoutId="goals-sort-indicator" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="absolute inset-0 rounded-lg bg-white/[0.09] ring-1 ring-inset ring-white/[0.08]" /> : null}
                            <Icon size={15} aria-hidden className="relative" />
                            <span className="relative">{label}</span>
                        </button>
                    );
                })}
            </div>
            {action}
        </div>
    );
}
