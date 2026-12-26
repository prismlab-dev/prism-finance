import { useContext } from "react";
import { currencyFormatter } from "../../../lib/formatters";
import { HIDDEN_AMOUNT } from "../../../mobile/useHiddenAmounts";
import { HiddenAmountsContext } from "./hiddenAmountsContext";

interface PlanningAmountProps {
    value: number;
    /** `currency`: R$ 1.234,56 · `whole`: R$ 1.234 */
    format?: "currency" | "whole";
    signed?: boolean;
    className?: string;
}

const WHOLE = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** Valor do Planejamento: nunca quebra de linha e respeita "ocultar valores" do mobile. */
export function PlanningAmount({ value, format = "currency", signed = false, className = "" }: PlanningAmountProps) {
    const hidden = useContext(HiddenAmountsContext);
    const formatter = format === "currency" ? currencyFormatter : WHOLE;
    const text = `${signed && value > 0 ? "+" : ""}${formatter.format(value)}`;

    return <span className={`whitespace-nowrap tabular-nums ${className}`}>{hidden ? <span aria-label="Valor oculto">{HIDDEN_AMOUNT}</span> : text}</span>;
}
