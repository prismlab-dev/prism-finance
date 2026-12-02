import type { TeamExpense, TeamExpenseShare, TeamSplitMode } from "../finance/teamExpense";

export interface TeamSplitInput {
    teamId: string;
    kind?: "expense" | "income";
    mode: TeamSplitMode;
    categoryId: string | null;
    note?: string;
    total: number;
    /** Membros incluídos e o valor digitado (% ou R$; ignorado em "equal"). */
    members: { memberId: string; value: number; paidAt?: string; settledAmount?: number }[];
}

/**
 * Divide o total em centavos proporcional aos pesos, somando exatamente o total.
 * Os centavos que sobram vão para as maiores frações; no empate, para quem vem
 * primeiro na lista. Mesma regra de team_expense_rows (migration 048).
 */
export function splitCents(total: number, weights: number[]): number[] {
    const totalCents = Math.round(total * 100);
    const weightSum = weights.reduce((acc, weight) => acc + weight, 0);
    const raw = weights.map((weight) => (weightSum > 0 ? (totalCents * weight) / weightSum : 0));
    const cents = raw.map(Math.floor);
    let leftover = totalCents - cents.reduce((acc, value) => acc + value, 0);
    raw.map((value, index) => ({ index, fraction: value - cents[index] }))
        .sort((a, b) => b.fraction - a.fraction || a.index - b.index)
        .forEach(({ index }) => {
            if (leftover-- > 0) cents[index] += 1;
        });
    return cents.map((value) => value / 100);
}

/**
 * O formulário só lista quem está na equipe: a parte salva de um ex-membro volta
 * como estava (valor e confirmação), na posição original, para a divisão não mudar.
 */
export function keepFormerMemberShares(members: TeamSplitInput["members"], saved: TeamExpenseShare[], activeIds: string[]): TeamSplitInput["members"] {
    const former = saved.filter((share) => !activeIds.includes(share.memberId)).map(({ memberId, value, paidAt, settledAmount }) => ({ memberId, value, paidAt, settledAmount }));
    const position = (memberId: string) => {
        const index = saved.findIndex((share) => share.memberId === memberId);
        return index < 0 ? saved.length : index;
    };
    return [...members, ...former].sort((a, b) => position(a.memberId) - position(b.memberId));
}

/** Monta a divisão ou explica o que falta; o Postgres revalida ao gravar. */
export function buildTeamSplit({ teamId, kind = "expense", mode, categoryId, note, total, members }: TeamSplitInput): { teamExpense: TeamExpense } | { error: string } {
    const extra = note?.trim() ? { note: note.trim() } : {};
    if (mode === "team") return { teamExpense: { kind, teamId, mode, shares: [], categoryId, ...extra } };
    if (members.length === 0) return { error: "Escolha quem divide a despesa." };

    const cents = (value: number) => Math.round(value * 100);
    const sum = members.reduce((acc, member) => acc + cents(member.value), 0);
    if (mode === "percent" && sum !== 10000) return { error: `As porcentagens somam ${sum / 100}%, precisam somar 100%.` };
    if (mode === "fixed" && sum !== cents(total)) return { error: "Os valores da divisão precisam somar o total da despesa." };

    const shares = members.map((member) => ({
        memberId: member.memberId,
        value: mode === "equal" ? 0 : cents(member.value) / 100,
        ...(member.paidAt ? { paidAt: member.paidAt } : {}),
        ...(member.paidAt && member.settledAmount ? { settledAmount: member.settledAmount } : {}),
    }));
    return { teamExpense: { kind, teamId, mode, shares, categoryId, ...extra } };
}
