import { ChevronDown, Plus, Search } from "lucide-react";
import { Fragment, useRef, useState, type MouseEvent } from "react";
import { PlanningAmount } from "./PlanningAmount";
import type { PlanningBoardRow, PlanningBoardTable } from "./planningBoard";
import { PlanningResizeHandle } from "./PlanningResizeHandle";
import { PlanningToggleRow } from "./PlanningToggleRow";
import { DEFAULT_TABLE_ROWS, MIN_TABLE_ROWS, usePlanningTableRows } from "./usePlanningTableRows";

interface PlanningTableProps {
    table: PlanningBoardTable;
    onToggleTable: () => void;
    onToggleRow: (row: PlanningBoardRow) => void;
    onRowMenu: (event: MouseEvent, row: PlanningBoardRow) => void;
    onAdd: () => void;
    /** Um cartão só: o título responde pelas ações da fatura. */
    onTitleContextMenu?: (event: MouseEvent) => void;
}

function normalizeSearchText(value: string): string {
    return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function PlanningTable({ table, onToggleTable, onToggleRow, onRowMenu, onAdd, onTitleContextMenu }: PlanningTableProps) {
    const { title, ignored, rows } = table;
    const [expanded, setExpanded] = useState(false);
    const [search, setSearch] = useState("");
    const [limit, setLimit] = usePlanningTableRows(table.id);
    const [resizing, setResizing] = useState(false);
    const listRef = useRef<HTMLDivElement>(null);
    // A busca não some quando o card é aumentado.
    const searchable = rows.length > DEFAULT_TABLE_ROWS;
    const query = searchable ? normalizeSearchText(search.trim()) : "";
    const found = query ? rows.filter((row) => normalizeSearchText(row.label).includes(query)) : rows;
    const collapsible = !query && rows.length > limit;
    const resizable = !query && rows.length > MIN_TABLE_ROWS;
    const visibleRows = collapsible && !expanded ? rows.slice(0, limit) : found;
    const getRowHeight = () => (listRef.current && visibleRows.length ? listRef.current.offsetHeight / visibleRows.length : 0);
    const Icon = table.icon;

    return (
        <section className={`flex min-w-0 flex-col rounded-2xl border p-2 ${resizing ? "select-none border-accent/40" : "border-white/[0.08]"} ${ignored ? "border-dashed" : "bg-surface"}`} aria-label={title}>
            <h3>
                <button
                    type="button"
                    onClick={onToggleTable}
                    onContextMenu={onTitleContextMenu}
                    aria-pressed={!ignored}
                    title={ignored ? "Ativar tabela" : "Ignorar tabela"}
                    className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-md px-2 py-3 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-white/30"
                >
                    <Icon size={16} className={ignored ? "text-white/30" : table.iconClassName} aria-hidden />
                    <span className="text-base font-semibold text-white">{title}</span>
                    <PlanningAmount
                        value={table.flow || table.total >= 0 ? table.total : -table.total}
                        signed={Boolean(table.flow) || table.total < 0}
                        className={`text-base ${ignored ? "text-white/40" : table.flow && table.total ? (table.total < 0 ? "text-red-400" : "text-emerald-300") : "text-white"}`}
                    />
                    {table.caption ? <span className="col-span-2 col-start-2 text-xs font-normal text-white/45">{table.caption}</span> : null}
                </button>
            </h3>
            {searchable ? (
                <label className="mx-2 mb-1 flex h-8 items-center gap-2 border-b border-white/[0.08] text-white/40 focus-within:border-accent/50">
                    <Search size={13} aria-hidden />
                    <input
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder={`Buscar em ${title}`}
                        aria-label={`Buscar em ${title}`}
                        className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none placeholder:text-white/35"
                    />
                </label>
            ) : null}

            <div ref={listRef} className={`flex flex-col gap-1 ${ignored ? "opacity-40" : ""}`}>
                {visibleRows.map((row, index) => (
                    <Fragment key={row.key}>
                        {table.flow && (index === 0 || Boolean(visibleRows[index - 1].muted) !== Boolean(row.muted)) ? (
                            <p className="flex justify-between gap-2 px-2 pt-2 text-[11px] text-white/40">
                                {row.muted ? (
                                    <>
                                        <span>Entre suas carteiras</span>
                                        <span>não muda o saldo</span>
                                    </>
                                ) : (
                                    "Mudam o saldo"
                                )}
                            </p>
                        ) : null}
                        <PlanningToggleRow row={row} onToggle={() => onToggleRow(row)} onContextMenu={(event) => onRowMenu(event, row)} />
                    </Fragment>
                ))}
                {query && found.length === 0 ? <p className="px-2 py-4 text-center text-xs text-white/55">Nada com “{search.trim()}” neste mês.</p> : null}
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-1.5">
                <button
                    type="button"
                    onClick={onAdd}
                    className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-accent-bright transition-colors hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-accent/60"
                >
                    <Plus size={14} aria-hidden />
                    {table.addLabel}
                </button>
                <div className="flex items-center">
                    {collapsible ? (
                        <button
                            type="button"
                            onClick={() => setExpanded((value) => !value)}
                            aria-expanded={expanded}
                            className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-white/55 transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-2 focus-visible:outline-white/30"
                        >
                            {expanded ? "Ver menos" : `Ver mais ${rows.length - limit}`}
                            <ChevronDown size={12} className={expanded ? "rotate-180" : ""} aria-hidden />
                        </button>
                    ) : null}
                    {resizable ? (
                        <PlanningResizeHandle
                            rows={Math.min(limit, rows.length)}
                            total={rows.length}
                            getRowHeight={getRowHeight}
                            onResize={(next) => {
                                setExpanded(false);
                                setLimit(next);
                            }}
                            onDragChange={setResizing}
                        />
                    ) : null}
                </div>
            </div>
        </section>
    );
}
