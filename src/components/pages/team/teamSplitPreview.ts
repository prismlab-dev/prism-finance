import type { TeamSplitMode } from "../../../context/finance/teamExpense";
import { splitCents, type TeamSplitInput } from "../../../context/team/teamExpenseSplit";

/** Parte de cada um antes de salvar, com o mesmo arredondamento que a equipe vê depois. */
export function previewShares(entries: TeamSplitInput["members"], total: number, mode: TeamSplitMode): Map<string, number> {
    if (mode === "team") return new Map();
    const weights = entries.map((entry) => (mode === "equal" ? 1 : entry.value));
    // Porcentagem incompleta: o que falta para 100% fica fora da prévia.
    const missingPercent = mode === "percent" ? [Math.max(0, 100 - weights.reduce((sum, weight) => sum + weight, 0))] : [];
    const amounts = mode === "fixed" ? weights : splitCents(total, [...weights, ...missingPercent]);
    return new Map(entries.map((entry, index) => [entry.memberId, amounts[index] ?? 0]));
}

/** Quanto falta (positivo) ou sobra (negativo) para a divisão fechar, na unidade do modo. */
export function splitRemainder(entries: TeamSplitInput["members"], total: number, mode: TeamSplitMode): number {
    const sum = entries.reduce((acc, entry) => acc + entry.value, 0);
    return Math.round(((mode === "percent" ? 100 : total) - sum) * 100) / 100;
}

/** Texto digitado em "%" ou "R$" → número; aceita "1.140,00", "1.140" e "33,5". */
export function parseSplitValue(raw: string): number {
    const text = raw.trim();
    const thousands = text.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(text);
    return Number((thousands ? text.replace(/\./g, "") : text).replace(",", ".")) || 0;
}
