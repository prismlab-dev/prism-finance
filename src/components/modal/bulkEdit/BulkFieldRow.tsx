import { useId, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Switch } from "../../ui/Switch";

interface BulkFieldRowProps {
    label: string;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    disabled?: boolean;
    /** Motivo de o campo não valer para esta seleção; trava o switch. */
    unavailable?: string;
    /** Texto da linha desligada. */
    offText?: string;
    /** Controle do novo valor; só aparece com a linha ligada. */
    children?: ReactNode;
}

/** Linha "O que mudar": o switch liga o campo e revela o controle no mesmo lugar. No celular o rótulo vai acima do valor. */
export function BulkFieldRow({ label, checked, onCheckedChange, disabled = false, unavailable, offText = "Manter como está", children }: BulkFieldRowProps) {
    const id = useId();
    const on = checked && !unavailable;
    return (
        <div className={`grid min-h-[52px] grid-cols-[36px_minmax(0,1fr)] content-center items-center gap-x-3 px-3.5 py-1.5 transition-colors sm:grid-cols-[36px_108px_minmax(0,1fr)] sm:py-0 ${on ? "focus-within:bg-white/[0.03]" : ""} ${unavailable ? "opacity-60" : ""}`}>
            <div className="row-span-2 sm:row-span-1">
                <Switch id={id} checked={on} onCheckedChange={onCheckedChange} disabled={disabled || Boolean(unavailable)} />
            </div>
            <label htmlFor={id} className={`cursor-pointer text-xs transition-colors sm:flex sm:min-h-[52px] sm:items-center sm:text-sm ${on ? "text-white/55 sm:text-white" : "text-white/55"}`}>
                {label}
            </label>
            <div className="relative col-start-2 min-w-0 sm:col-start-3">
                {on ? (
                    <>
                        {children}
                        <ChevronRight size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 text-white/40" />
                    </>
                ) : (
                    <span className={`block text-white/40 ${unavailable ? "text-xs" : "truncate text-sm"}`}>{unavailable ?? offText}</span>
                )}
            </div>
        </div>
    );
}
