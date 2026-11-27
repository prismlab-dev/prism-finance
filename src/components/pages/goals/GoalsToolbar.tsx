import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { IconTextField } from "../../transactions/IconTextField";
import type { GoalSort } from "./useGoalsPage";

const SORT_OPTIONS: { value: GoalSort; label: string }[] = [
    { value: "price", label: "Preço" },
    { value: "priority", label: "Prioridade" },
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
            <div role="radiogroup" aria-label="Ordenar por" className="inline-flex rounded-xl border border-white/[0.08] bg-black/25 p-0.5 text-xs font-medium">
                {SORT_OPTIONS.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={sort === option.value}
                        onClick={() => onSortChange(option.value)}
                        className={`rounded-lg px-3 py-1.5 transition-colors ${sort === option.value ? "bg-white/10 text-white" : "text-white/55 hover:text-white"}`}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
            {action}
        </div>
    );
}
