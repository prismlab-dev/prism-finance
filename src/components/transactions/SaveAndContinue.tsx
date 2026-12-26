import { useEffect, useState } from "react";
import { Button } from "../ui/Button";

const SAVED_FLASH_MS = 1600;

/** Remounts the form (via `formKey`) after each "Salvar e continuar"; `justSaved` survives the remount to flash the button. */
export function useSaveAndContinue() {
    const [formKey, setFormKey] = useState(0);
    const [justSaved, setJustSaved] = useState(false);

    useEffect(() => {
        if (!justSaved) return;
        const timeout = window.setTimeout(() => setJustSaved(false), SAVED_FLASH_MS);
        return () => window.clearTimeout(timeout);
    }, [justSaved, formKey]);

    const markSaved = () => {
        setJustSaved(true);
        setFormKey((current) => current + 1);
    };

    return { formKey, justSaved, markSaved };
}

interface FormActionButtonsProps {
    submitting: boolean;
    justSaved: boolean;
    submitLabel: string;
    onCancel: () => void;
    onSubmit: () => void;
    /** Omit to hide "Salvar e continuar" (e.g. when editing). */
    onContinue?: () => void;
    continueDisabled?: boolean;
}

export function FormActionButtons({ submitting, justSaved, submitLabel, onCancel, onSubmit, onContinue, continueDisabled }: FormActionButtonsProps) {
    const [clicked, setClicked] = useState<"submit" | "continue" | null>(null);
    const loading = (action: "submit" | "continue") => submitting && clicked === action;

    return (
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button variant="ghost" onClick={onCancel} disabled={submitting} className="h-10 px-4">
                Cancelar
            </Button>
            {onContinue ? (
                <Button
                    variant="secondary"
                    onClick={() => { setClicked("continue"); onContinue(); }}
                    disabled={submitting || continueDisabled}
                    aria-live="polite"
                    className={`h-10 px-4 ${justSaved ? "text-accent-bright!" : ""}`}
                >
                    {loading("continue") ? <Saving /> : justSaved && !submitting ? "Salvo!" : "Salvar e continuar"}
                </Button>
            ) : null}
            <Button variant="primary" onClick={() => { setClicked("submit"); onSubmit(); }} disabled={submitting} className="h-10 min-w-36 px-5">
                {loading("submit") ? <Saving /> : submitLabel}
            </Button>
        </div>
    );
}

function Saving() {
    return <span className="animate-pulse motion-reduce:animate-none">Salvando...</span>;
}
