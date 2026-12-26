import { useState } from "react";
import { formatCurrencyBRL } from "../../transactions/transactionView";
import { BudgetIconTile } from "./BudgetIconTile";
import { groupBudgetEntries } from "./budgetPreviewGroups";
import { formatDayMonth } from "./BudgetTransactionRow";
import type { BudgetRulesPreview, BudgetTransactionEntry } from "./budgetUtils";

interface BudgetRulesPreviewPanelProps {
    preview: BudgetRulesPreview;
    monthLabel: string;
    budgetNameById: Map<string, string>;
}

const COLLAPSED_ROWS_PER_GROUP = 2;

function EntryRow({ entry, budgetNameById }: { entry: BudgetTransactionEntry; budgetNameById: Map<string, string> }) {
    const { transaction, isForecast, alsoInBudgetIds } = entry;
    const others = alsoInBudgetIds.map((id) => budgetNameById.get(id) ?? "outro orçamento").join(" e ");

    return (
        <li className={`flex items-center gap-2.5 py-1.5 text-[13px] ${isForecast ? "text-white/55" : "text-white"}`}>
            <span className="min-w-0 flex-1">
                <span className="block truncate">{transaction.description || transaction.category.label}</span>
                <span className="block truncate text-[11px] text-white/40">
                    {formatDayMonth(transaction.date)}
                    {isForecast ? " · previsto" : ""}
                    {others ? <span className="text-amber-200"> · também em {others}</span> : null}
                </span>
            </span>
            <span className="whitespace-nowrap font-mono">{formatCurrencyBRL(transaction.value)}</span>
        </li>
    );
}

/** O que as regras em edição puxam no mês, agrupado por categoria. No celular ficam só os grupos. */
export function BudgetRulesPreviewPanel({ preview, monthLabel, budgetNameById }: BudgetRulesPreviewPanelProps) {
    const [isExpanded, setIsExpanded] = useState(false);
    const { entries } = preview;
    const groups = groupBudgetEntries(entries);
    const shared = entries.filter((entry) => entry.alsoInBudgetIds.length > 0);
    const sharedNames = [...new Set(shared.flatMap((entry) => entry.alsoInBudgetIds.map((id) => budgetNameById.get(id) ?? "outro orçamento")))].join(" e ");
    const hasHidden = groups.some((group) => group.entries.length > COLLAPSED_ROWS_PER_GROUP);

    if (entries.length === 0) {
        return <p className="shrink-0 rounded-xl border border-dashed border-white/[0.08] px-3 py-6 text-center text-[13px] text-white/45">Nenhuma despesa em {monthLabel}</p>;
    }

    return (
        <section className="flex shrink-0 flex-col gap-2">
            {shared.length > 0 ? (
                <p className="text-xs text-amber-200">
                    {shared.length} também {shared.length === 1 ? "entra" : "entram"} em {sharedNames}
                </p>
            ) : null}

            {groups.map((group) => (
                <div key={group.key} className="rounded-xl border border-white/[0.08] bg-surface">
                    <div className="flex items-center gap-2.5 px-3 py-2.5 text-[13px]">
                        <BudgetIconTile iconName={group.iconName} color={group.color} />
                        <span className="min-w-0 truncate font-medium">{group.name}</span>
                        <span className="font-mono text-[11px] text-white/40">{group.entries.length}</span>
                        <span className="ml-auto whitespace-nowrap font-mono font-medium">R$ {formatCurrencyBRL(group.total)}</span>
                    </div>
                    <ul className="border-t border-white/[0.08] py-1 pl-[54px] pr-3 max-sm:hidden">
                        {(isExpanded ? group.entries : group.entries.slice(0, COLLAPSED_ROWS_PER_GROUP)).map((entry) => (
                            <EntryRow key={entry.transaction.id} entry={entry} budgetNameById={budgetNameById} />
                        ))}
                    </ul>
                </div>
            ))}

            {hasHidden ? (
                <button type="button" onClick={() => setIsExpanded((current) => !current)} className="self-center text-xs text-white/55 underline-offset-2 hover:text-white hover:underline max-sm:hidden">
                    {isExpanded ? "Mostrar menos" : `Ver todas as ${entries.length}`}
                </button>
            ) : null}
        </section>
    );
}
