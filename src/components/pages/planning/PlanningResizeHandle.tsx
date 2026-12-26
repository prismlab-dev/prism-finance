import { ChevronsUpDown } from "lucide-react";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { DEFAULT_TABLE_ROWS, MIN_TABLE_ROWS } from "./usePlanningTableRows";

interface PlanningResizeHandleProps {
    rows: number;
    total: number;
    /** Altura média de uma linha, para o arrasto encaixar em linhas inteiras. */
    getRowHeight: () => number;
    onResize: (rows: number) => void;
    onDragChange: (dragging: boolean) => void;
}

export function PlanningResizeHandle({ rows, total, getRowHeight, onResize, onDragChange }: PlanningResizeHandleProps) {
    const drag = useRef<{ y: number; rows: number; height: number } | null>(null);
    const resize = (next: number) => {
        const clamped = Math.max(MIN_TABLE_ROWS, Math.min(total, next));
        if (clamped !== rows) onResize(clamped);
    };

    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { y: event.clientY, rows, height: getRowHeight() };
        onDragChange(true);
    };
    const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
        const start = drag.current;
        if (start && start.height > 0) resize(start.rows + Math.round((event.clientY - start.y) / start.height));
    };
    const stop = () => {
        drag.current = null;
        onDragChange(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        resize(rows + (event.key === "ArrowDown" ? 1 : -1));
    };

    return (
        <button
            type="button"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stop}
            onPointerCancel={stop}
            onKeyDown={handleKeyDown}
            onDoubleClick={() => onResize(DEFAULT_TABLE_ROWS)}
            aria-label={`Ajustar altura do card: ${rows} linhas. Use as setas para cima e para baixo.`}
            title="Arraste para ajustar a altura; duplo clique volta ao padrão"
            className="cursor-ns-resize touch-none rounded-md px-2 py-1.5 text-white/55 transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-2 focus-visible:outline-white/30 active:bg-accent/[0.14] active:text-accent-bright"
        >
            <ChevronsUpDown size={14} aria-hidden />
        </button>
    );
}
