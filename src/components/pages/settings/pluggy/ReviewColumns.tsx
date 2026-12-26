import type { ReactNode } from "react";
import { useModal } from "../../../../context/ModalContext";
import { formatCurrency } from "../../../../lib/formatters";
import { SummaryPanel } from "../../../transactions/TransactionSummaryPanel";
import { Button } from "../../../ui/Button";

interface ReviewColumnsProps {
    header: ReactNode;
    summary: ReactNode;
    children: ReactNode;
    busy: boolean;
    done: boolean;
    count: number;
    hint: string;
    onConfirm: () => void;
}

/** Ficha à esquerda e "Como vai ficar" à direita, como no modal de transação. */
export function ReviewColumns({ header, summary, children, busy, done, count, hint, onConfirm }: ReviewColumnsProps) {
    const { closeModal } = useModal();
    return (
        <>
            <div className="elegant-scrollbar flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
                {header}
                {children}
            </div>
            <SummaryPanel
                onClose={closeModal}
                closeDisabled={busy}
                actions={
                    <>
                        <Button variant="ghost" onClick={closeModal} disabled={busy} className="h-10 w-full">
                            {done ? "Fechar" : "Cancelar"}
                        </Button>
                        <Button variant="primary" onClick={onConfirm} disabled={busy || count < 1} className="h-10 w-full">
                            {busy ? "Importando..." : `Importar ${count || ""}`}
                        </Button>
                        <p className="text-center text-xs text-white/40">{hint}</p>
                    </>
                }
            >
                {summary}
            </SummaryPanel>
        </>
    );
}

export function Figure({ label, value, compare = false }: { label: string; value: number; compare?: boolean }) {
    const matches = compare && Math.abs(value) < 0.005;
    return (
        <div aria-live="polite">
            <p className="mb-1 text-xs text-white/55">{label}</p>
            <p className={`font-mono text-[22px] leading-tight ${compare ? (matches ? "text-emerald-300" : "text-amber-300") : ""}`}>
                {matches ? "confere" : formatCurrency(value)}
            </p>
        </div>
    );
}

export function Note({ label, lines }: { label: string; lines: (string | false)[] }) {
    const shown = lines.filter((line): line is string => Boolean(line));
    if (shown.length < 1) return null;
    return (
        <div className="hidden sm:block">
            <p className="mb-1 text-xs text-white/55">{label}</p>
            {shown.map((line) => (
                <p key={line} className="text-sm text-white">
                    {line}
                </p>
            ))}
        </div>
    );
}
