import type { HTMLAttributes } from "react";

export type AlertTone = "error" | "warning" | "success" | "info";

export interface AlertProps extends HTMLAttributes<HTMLParagraphElement> {
    /** `error` e `warning` usam `role="alert"`; `success` e `info` usam `role="status"`. */
    tone?: AlertTone;
}

const BASE_CLASS = "rounded-xl border px-3 py-2 text-sm";

const TONE_CLASS: Record<AlertTone, string> = {
    error: "border-red-400/25 bg-red-500/10 text-red-100",
    warning: "border-amber-400/25 bg-amber-500/10 text-amber-200",
    success: "border-emerald-400/25 bg-emerald-500/10 text-emerald-100",
    info: "border-white/[0.08] bg-white/[0.04] text-white/70",
};

/** Caixa de mensagem inline (erro de envio, item não encontrado, confirmação). Margens ficam no `className`. */
export function Alert({ tone = "error", className = "", role, ...props }: AlertProps) {
    return <p role={role ?? (tone === "success" || tone === "info" ? "status" : "alert")} className={`${BASE_CLASS} ${TONE_CLASS[tone]} ${className}`.trim()} {...props} />;
}
