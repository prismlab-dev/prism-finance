import type { GoalMovement } from "../../../context/finance/domainTypes";

export interface GoalMovementMonth {
    monthKey: string;
    total: number;
    movements: GoalMovement[];
}

/** Movimentos da meta (reservas e devoluções), do mais recente, agrupados por mês. */
export function buildGoalMovements(goal: { movements: readonly GoalMovement[] }): GoalMovementMonth[] {
    const movements = [...goal.movements].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const months: GoalMovementMonth[] = [];
    for (const movement of movements) {
        const monthKey = movement.date.slice(0, 7);
        const last = months[months.length - 1];
        if (last?.monthKey === monthKey) {
            last.movements.push(movement);
            last.total += movement.amount;
        } else {
            months.push({ monthKey, total: movement.amount, movements: [movement] });
        }
    }
    return months;
}
