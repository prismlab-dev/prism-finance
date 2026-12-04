const MONTH_FORMATTER = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" });

/** "2027-03" → "Mar/2027". */
export function formatGoalMonth(monthKey: string): string {
    const [year, month] = monthKey.split("-").map(Number);
    const [monthLabel] = MONTH_FORMATTER.formatToParts(new Date(year, month - 1, 1)).filter((part) => part.type === "month").map((part) => part.value.replace(".", ""));
    return `${monthLabel.charAt(0).toUpperCase()}${monthLabel.slice(1)}/${year}`;
}

const LONG_MONTH_FORMATTER = new Intl.DateTimeFormat("pt-BR", { month: "long" });

/** "2027-03" → "Março de 2027". */
export function formatGoalMonthLong(monthKey: string): string {
    const [year, month] = monthKey.split("-").map(Number);
    const monthLabel = LONG_MONTH_FORMATTER.format(new Date(year, month - 1, 1));
    return `${monthLabel.charAt(0).toUpperCase()}${monthLabel.slice(1)} de ${year}`;
}

export function shiftGoalMonth(monthKey: string, offset: number): string {
    const [year, month] = monthKey.split("-").map(Number);
    const index = year * 12 + month - 1 + offset;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

const GOAL_COLORS = ["#34d399", "#60a5fa", "#f472b6", "#fbbf24", "#a78bfa", "#22d3ee", "#fb923c"];

export function goalColor(index: number): string {
    return GOAL_COLORS[index % GOAL_COLORS.length];
}
