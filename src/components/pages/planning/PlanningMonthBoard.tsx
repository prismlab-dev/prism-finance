import type { ReactNode } from "react";
import { EmptyState } from "../../ui/EmptyState";
import { PlanningMonthList } from "./PlanningMonthList";
import { PlanningMonthSummary } from "./PlanningMonthSummary";
import { PlanningTable } from "./PlanningTable";
import type { PlanningTableId } from "./planningTables";
import type { usePlanningPage } from "./usePlanningPage";
import { usePlanningRowMenu } from "./usePlanningRowMenu";

const COLUMNS: PlanningTableId[][] = [["income", "transfers"], ["expense", "invoice"], ["budgets", "goals", "simulations"]];

/** Lista de meses à esquerda e o mês aberto à direita; usado no desktop e no mobile. */
export function PlanningMonthBoard({ planning, toolbar }: { planning: ReturnType<typeof usePlanningPage>; toolbar?: ReactNode }) {
    const { selectedMonth, board, cardColumn } = planning;
    const { openMenu, menu } = usePlanningRowMenu(selectedMonth?.monthKey ?? null, planning.rowMenuHandlers);

    if (!selectedMonth || !board) {
        return (
            <div className="flex flex-col gap-3">
                {toolbar}
                <EmptyState variant="dashed">Nenhum mês disponível para planejar.</EmptyState>
            </div>
        );
    }

    const end = selectedMonth.currentAccumulated;
    const balance = selectedMonth.currentMonthBalance;
    const income = selectedMonth.currentIncome;

    return (
        <div className="grid items-start gap-6 xl:grid-cols-[22.5rem_minmax(0,1fr)]">
            <div className="min-w-0 xl:sticky xl:top-[calc(var(--app-header-offset,5.5rem)+0.5rem)] xl:flex xl:h-[calc(100dvh-var(--app-header-offset,5.5rem)-1.5rem)] xl:flex-col xl:[html[data-layout=lumen]_&]:top-0 xl:[html[data-layout=lumen]_&]:h-[calc(100dvh-var(--app-header-height,3.5rem)-2rem)]">
                <PlanningMonthList months={planning.monthList} selectedMonthKey={selectedMonth.monthKey} onSelect={planning.handleSelectMonth} />
            </div>

            <div className="@container flex min-w-0 flex-col gap-4 text-left">
                {toolbar}
                <PlanningMonthSummary start={end - balance} income={income} outflow={income - balance} end={end} tables={Object.values(board).filter((table) => table !== null)} />

                <div className="grid items-start gap-2 @xl:grid-cols-2 @[52rem]:grid-cols-3">
                    {COLUMNS.map((ids) => (
                        <div key={ids[0]} className="flex min-w-0 flex-col gap-2">
                            {ids.map((id) => {
                                const card = id === "invoice" ? cardColumn : null;
                                const table = card?.table ?? board[id];
                                const invoiceRow = card?.invoiceRow;
                                // Fatura desligada pelo próprio item volta por ele; senão o título vale para a tabela.
                                const toggle = invoiceRow && !invoiceRow.active && !board.invoice?.ignored ? () => planning.rowMenuHandlers.onToggle(invoiceRow.target) : () => planning.handleToggleTable(id);
                                return table ? (
                                    <PlanningTable
                                        key={`${selectedMonth.monthKey}:${id}`}
                                        table={table}
                                        onToggleTable={toggle}
                                        onTitleContextMenu={invoiceRow ? (event) => openMenu(event, invoiceRow) : undefined}
                                        onToggleRow={(row) => planning.rowMenuHandlers.onToggle(row.target)}
                                        onRowMenu={openMenu}
                                        onAdd={() => planning.handleAddToTable(id)}
                                    />
                                ) : null;
                            })}
                        </div>
                    ))}
                </div>

            </div>
            {menu}
        </div>
    );
}
