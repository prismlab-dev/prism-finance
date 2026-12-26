import type { ButtonHTMLAttributes } from "react";
import { forwardRef } from "react";

export type ButtonVariant = "primary" | "secondary" | "success" | "danger" | "solid" | "ghost" | "link";
export type ButtonSize = "sm" | "md" | "lg";
export type ButtonShape = "rounded" | "pill";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    /**
     * `primary` = CTA principal em véu teal (uma por tela), `secondary` = pílula tonal neutra (cancelar), `success`/`danger` = ação confirmada, `solid` = CTA branco,
     * `ghost` = sem borda (ação terciária), `link` = texto sublinhado no hover, sem padding.
     */
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** Padrão `pill` (direção C · Pílula tonal, tom C1 Véu teal); `rounded` fica para botões que precisam encaixar em grade. */
    shape?: ButtonShape;
}

const BASE_CLASS =
    "inline-flex items-center justify-center gap-1.5 border transition-[background-color,color,transform] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent/60";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
    primary: "border-transparent bg-accent/[0.16] font-semibold text-accent-bright hover:bg-accent/[0.24] active:bg-accent/[0.3]",
    secondary: "border-transparent bg-white/[0.08] font-medium text-white/[0.88] hover:bg-white/[0.13] hover:text-white active:bg-white/[0.16]",
    success: "border-transparent bg-emerald-400/[0.14] font-semibold text-emerald-300 hover:bg-emerald-400/[0.22]",
    danger: "border-transparent bg-red-500/[0.14] font-semibold text-red-300 hover:bg-red-500/[0.22] active:bg-red-500/[0.28]",
    solid: "border-transparent bg-white font-semibold text-canvas hover:bg-white/85",
    ghost: "border-transparent bg-transparent font-medium text-white/60 hover:bg-white/[0.06] hover:text-white active:bg-white/[0.12]",
    link: "border-transparent bg-transparent text-sm text-neutral-400 underline-offset-[3px] hover:text-white hover:underline active:scale-100",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
    sm: "px-2.5 py-1 text-xs",
    md: "px-3 py-2 text-sm",
    lg: "px-4 py-3 text-sm",
};

const SHAPE_CLASS: Record<ButtonShape, string> = {
    rounded: "rounded-xl",
    pill: "rounded-full",
};

/** Botão de texto padrão do app. Largura mínima e margens ficam por conta do `className` de quem usa. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { variant = "secondary", size = "md", shape = "pill", type = "button", className = "", ...props },
    ref,
) {
    const sizeClass = variant === "link" ? "" : SIZE_CLASS[size];
    return (
        <button
            ref={ref}
            type={type}
            className={`${BASE_CLASS} ${SHAPE_CLASS[shape]} ${VARIANT_CLASS[variant]} ${sizeClass} ${className}`.trim()}
            {...props}
        />
    );
});
