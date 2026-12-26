import { Ban, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import type { PlanningBudgetRule } from "../../../context/FinanceContext";
import { getBudgetRuleKey } from "../../../context/finance/planningBudgets";
import { AnchoredOverlay } from "../../transactions/AnchoredOverlay";
import type { BudgetRuleTone } from "./BudgetRuleField";
import { BUDGET_RULE_KIND_BY_ID, type BudgetRuleLabelResolver, type BudgetRuleOptions } from "./budgetRuleOptions";
import { buildBudgetRuleResults, type BudgetRuleResult } from "./budgetRuleResults";

interface BudgetRuleRowProps {
    tone: BudgetRuleTone;
    rules: PlanningBudgetRule[];
    options: BudgetRuleOptions;
    labelOf: BudgetRuleLabelResolver;
    usedRuleKeys: Set<string>;
    invalid?: boolean;
    onAdd: (tone: BudgetRuleTone, rule: PlanningBudgetRule) => void;
    onRemove: (tone: BudgetRuleTone, rule: PlanningBudgetRule) => void;
}

const TONE = {
    include: { label: "Entram", chip: "border-emerald-400/30 bg-emerald-500/10", icon: "text-emerald-400", text: "" },
    exclude: { label: "Ficam de fora", chip: "border-red-400/30 bg-red-500/10", icon: "text-red-400", text: "line-through decoration-red-300/50" },
} as const;

/** Uma linha do grupo de regras: as pílulas (ícone do tipo) e o campo que adiciona mais. */
export function BudgetRuleRow({ tone, rules, options, labelOf, usedRuleKeys, invalid = false, onAdd, onRemove }: BudgetRuleRowProps) {
    const [query, setQuery] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const rowRef = useRef<HTMLDivElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listId = useId();
    const results = useMemo(() => buildBudgetRuleResults(options, usedRuleKeys, query), [options, query, usedRuleKeys]);
    const safeIndex = Math.min(activeIndex, Math.max(results.length - 1, 0));
    const style = TONE[tone];

    useEffect(() => {
        if (isOpen) document.getElementById(`${listId}-${safeIndex}`)?.scrollIntoView({ block: "nearest" });
    }, [isOpen, listId, safeIndex]);

    const choose = (result: BudgetRuleResult, target: BudgetRuleTone = tone) => {
        onAdd(target, result.rule);
        setQuery("");
        setActiveIndex(0);
        inputRef.current?.focus();
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        switch (event.key) {
            case "ArrowDown":
            case "ArrowUp": {
                event.preventDefault();
                setIsOpen(true);
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActiveIndex((safeIndex + step + results.length) % Math.max(results.length, 1));
                break;
            }
            case "Enter":
                event.preventDefault();
                if (isOpen && results[safeIndex]) choose(results[safeIndex], event.shiftKey ? "exclude" : tone);
                break;
            case "Escape":
                setIsOpen(false);
                break;
            case "Backspace":
                if (!query && rules.length > 0) onRemove(tone, rules[rules.length - 1]);
                break;
        }
    };

    return (
        <div
            ref={rowRef}
            onClick={() => inputRef.current?.focus()}
            className={`grid min-h-12 cursor-text gap-x-3 gap-y-1 px-3.5 py-2.5 transition-colors first:rounded-t-xl last:rounded-b-xl focus-within:bg-white/[0.03] focus-within:shadow-[inset_2px_0_0_var(--color-accent)] sm:grid-cols-[120px_minmax(0,1fr)] ${invalid ? "shadow-[inset_2px_0_0_#fca5a5]" : ""}`}
        >
            <label htmlFor={`${listId}-input`} className="text-sm leading-7 text-white/55">
                {style.label}
            </label>

            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {rules.map((rule) => {
                    const label = labelOf(rule);
                    const Icon = BUDGET_RULE_KIND_BY_ID[rule.kind].icon;
                    return (
                        <span key={getBudgetRuleKey(rule)} className={`inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border pl-2.5 pr-1 text-xs text-white ${style.chip}`}>
                            <Icon size={13} aria-hidden="true" className={`shrink-0 ${style.icon}`} />
                            <span className="sr-only">{BUDGET_RULE_KIND_BY_ID[rule.kind].label}: </span>
                            <span className={`truncate ${style.text}`}>{label}</span>
                            <button
                                type="button"
                                onClick={(event) => {
                                    event.stopPropagation();
                                    onRemove(tone, rule);
                                }}
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                                aria-label={`Remover ${label}`}
                            >
                                <X size={11} />
                            </button>
                        </span>
                    );
                })}

                <input
                    id={`${listId}-input`}
                    ref={inputRef}
                    role="combobox"
                    aria-expanded={isOpen}
                    aria-controls={listId}
                    aria-activedescendant={isOpen && results.length > 0 ? `${listId}-${safeIndex}` : undefined}
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setActiveIndex(0);
                        setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onBlur={() => setIsOpen(false)}
                    onKeyDown={handleKeyDown}
                    placeholder="Adicionar…"
                    className="h-7 min-w-[6rem] flex-1 bg-transparent px-0.5 text-[13px] text-white outline-none placeholder:text-white/40"
                />
            </div>

            <AnchoredOverlay anchorRef={rowRef} overlayRef={overlayRef} isOpen={isOpen} preferredMaxHeight={340} surface="solid" className="p-1.5">
                <ul id={listId} role="listbox" aria-label={`Regras disponíveis: ${style.label}`} className="elegant-scrollbar max-h-72 overflow-y-auto pr-1">
                    {results.map((result, index) => {
                        const startsGroup = index === 0 || results[index - 1].groupLabel !== result.groupLabel;
                        const isActive = index === safeIndex;
                        const Icon = BUDGET_RULE_KIND_BY_ID[result.kind].icon;

                        return (
                            <li key={result.id} role="presentation">
                                {startsGroup ? <p className="px-2.5 pb-1 pt-2.5 text-[11px] text-white/40">{result.groupLabel}</p> : null}
                                <div
                                    id={`${listId}-${index}`}
                                    role="option"
                                    aria-selected={isActive}
                                    // Mantém o foco no campo para encadear várias escolhas.
                                    onMouseDown={(event) => event.preventDefault()}
                                    onMouseMove={() => setActiveIndex(index)}
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        choose(result);
                                    }}
                                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm ${isActive ? "bg-white/[0.08] text-white" : "text-white/75"} ${result.isSubcategory ? "pl-7" : ""}`}
                                >
                                    <Icon size={15} aria-hidden="true" className="shrink-0 text-white/55" />
                                    <span className="min-w-0 truncate">{result.label}</span>
                                    {result.context ? <span className="truncate text-xs text-white/40">{result.isSubcategory ? `em ${result.context}` : result.context}</span> : null}
                                    {tone === "include" ? (
                                        <button
                                            type="button"
                                            tabIndex={-1}
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                choose(result, "exclude");
                                            }}
                                            className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-red-200/80 transition-colors hover:bg-red-500/15 hover:text-red-100 ${isActive ? "" : "opacity-40 sm:opacity-0"}`}
                                            aria-label={`Deixar ${result.label} de fora`}
                                        >
                                            <Ban size={12} />
                                            <span className={isActive ? "" : "hidden"}>Deixar de fora</span>
                                        </button>
                                    ) : null}
                                </div>
                            </li>
                        );
                    })}
                </ul>
                {results.length === 0 ? <p className="px-2.5 py-2 text-sm text-white/45">{query.trim() ? "Isso já está nas regras." : "Tudo já está nas regras."}</p> : null}
            </AnchoredOverlay>
        </div>
    );
}
