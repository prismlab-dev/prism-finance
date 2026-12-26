export type PlanningMonthLevel = "ok" | "warn" | "risk" | "bad";

/** Quanto sobra em relação ao que sai no mês: abaixo de 15% pede atenção, abaixo de 5% está apertado. */
export function getPlanningMonthLevel(end: number, outflow: number): PlanningMonthLevel {
    if (end < 0) return "bad";
    if (end < outflow * 0.05) return "risk";
    return end < outflow * 0.15 ? "warn" : "ok";
}
