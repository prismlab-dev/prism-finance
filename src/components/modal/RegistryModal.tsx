import { useCallback, useState, type ReactNode } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { useModal } from "../../context/ModalContext";
import { handleSheetKeyDown } from "../transactions/TransactionSheet";
import { SummaryPanel, SummarySaveButtons } from "../transactions/TransactionSummaryPanel";
import { Alert } from "../ui/Alert";
import { ModalFooterAction, ModalPanel } from "./ModalChrome";

export const REGISTRY_MODAL_WIDTH = "920px";

export type SaveMode = "close" | "continue";

/** Salva uma vez só, fecha ou recomeça o formulário, e mostra o erro sem perder o que foi digitado. */
export function useRegistrySubmit(onSavedAndContinue: () => void) {
    const { closeModal } = useModal();
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const run = async (action: () => Promise<unknown>, mode: SaveMode = "close") => {
        if (submitting) return;
        setSubmitting(true);
        setError("");
        try {
            await action();
            if (mode === "continue") onSavedAndContinue();
            else closeModal();
        } catch (failure) {
            console.error("Failed to submit registry modal:", failure);
            setError(failure instanceof Error ? failure.message : "Não deu para salvar. Tente de novo.");
            setSubmitting(false);
        }
    };

    return { submitting, error, setError, run };
}

interface RegistryModalProps {
    title: string;
    children: ReactNode;
    /** Conteúdo da coluna "Como vai ficar". */
    preview: ReactNode;
    /** Ações do rodapé (arquivar, excluir). */
    footer?: ReactNode;
    error?: string;
    submitting: boolean;
    justSaved?: boolean;
    submitLabel?: string;
    submitDisabled?: boolean;
    /** O que salvar vai criar, sob o botão. */
    hint?: string;
    onSubmit: () => void;
    /** Omita na edição. */
    onContinue?: () => void;
}

export function RegistryModal({ title, children, preview, footer, error, submitting, justSaved = false, submitLabel = "Salvar", submitDisabled = false, hint, onSubmit, onContinue }: RegistryModalProps) {
    const { closeModal } = useModal();
    // Erro novo aparece mesmo com o formulário rolado.
    const revealError = useCallback((node: HTMLDivElement | null) => node?.scrollIntoView?.({ block: "nearest" }), []);
    const save = () => !submitDisabled && onSubmit();
    const saveAndContinue = onContinue ? () => !submitDisabled && onContinue() : undefined;

    return (
        <ModalPanel className="max-h-full p-0! sm:flex-row">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="shrink-0 px-5 pt-5">
                    <h2 className="text-xs uppercase tracking-[0.08em] text-white/40">{title}</h2>
                </header>
                <div className="elegant-scrollbar mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5" onKeyDown={(event) => handleSheetKeyDown(event, { submit: save, saveAndContinue })}>
                    {error ? <div key={error} ref={revealError}><Alert tone="error">{error}</Alert></div> : null}
                    {children}
                </div>
                {footer ? <footer className="flex shrink-0 flex-wrap gap-1 border-t border-white/[0.08] px-5 py-3.5">{footer}</footer> : null}
            </div>
            <SummaryPanel
                onClose={closeModal}
                closeDisabled={submitting}
                actions={<SummarySaveButtons submitting={submitting} justSaved={justSaved} submitLabel={submitLabel} submitDisabled={submitDisabled} onSubmit={save} onContinue={saveAndContinue} continueDisabled={submitDisabled} hint={hint} />}
            >
                {preview}
            </SummaryPanel>
        </ModalPanel>
    );
}

export function NameInput({ label, value, onChange, maxLength = 70, disabled = false, placeholder = label }: { placeholder?: string; label: string; value: string; onChange: (value: string) => void; maxLength?: number; disabled?: boolean }) {
    return (
        <input
            aria-label={label}
            autoFocus
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            maxLength={maxLength}
            disabled={disabled}
            className="field-embedded-input w-full shrink-0 border-0 border-b border-white/[0.08] bg-transparent pb-2.5 text-2xl font-medium text-white outline-none transition-colors placeholder:text-white/30 focus:border-accent/60 disabled:text-white/55 sm:text-[28px]"
        />
    );
}

export function PreviewItem({ mark, title, sub, value }: { mark: ReactNode; title: string; sub: string; value?: string }) {
    return (
        <div className="flex shrink-0 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-surface p-3">
            {mark}
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{title}</p>
                <p className="truncate text-xs text-white/40">{sub}</p>
            </div>
            {value ? <span className="whitespace-nowrap font-mono text-[13px]">{value}</span> : null}
        </div>
    );
}

export function ArchiveActions({ active, onToggle, onDelete, disabled }: { active: boolean; onToggle: () => void; onDelete: () => void; disabled: boolean }) {
    return (
        <>
            <ModalFooterAction onClick={onToggle} disabled={disabled}>
                {active ? <Trash2 size={15} /> : <RotateCcw size={15} />}
                {active ? "Arquivar" : "Reativar"}
            </ModalFooterAction>
            {active ? null : (
                <ModalFooterAction tone="danger" onClick={onDelete} disabled={disabled}>
                    <Trash2 size={15} /> Excluir em definitivo
                </ModalFooterAction>
            )}
        </>
    );
}

export function PreviewFigure({ label, value, sub }: { label: string; value: string; sub?: string }) {
    return (
        <div aria-live="polite">
            <p className="mb-1 text-xs text-white/55">{label}</p>
            <p className="break-words font-mono text-[22px] leading-tight">{value}</p>
            {sub ? <p className="mt-0.5 text-xs text-white/40">{sub}</p> : null}
        </div>
    );
}
