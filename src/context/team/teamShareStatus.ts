import type { TeamExpenseEntry, TeamShareClaim } from "../teamTypes";

export interface TeamShareStatus {
    memberId: string;
    /** Em aberto: o que falta da parte. Paga: a parte inteira. */
    amount: number;
    paid: boolean;
    /** Aviso do membro de que já mandou; só enquanto a parte não foi confirmada. */
    claim?: TeamShareClaim;
    /** Quanto da parte já veio por acertos; vai para settledAmount ao confirmar. */
    settled: number;
}

/**
 * Quem ainda deve a parte de cada despesa e quanto falta. A parte confirmada na
 * própria despesa (paidAt) está paga; acertos antigos pagos, registrados como
 * transação, ainda quitam as partes do devedor nas despesas do credor da mais
 * antiga para a mais nova, inclusive em parte. Parte confirmada consome o que dela
 * já tinha vindo por acertos (settledAmount), como nos saldos do banco.
 * ponytail: casa acerto e despesa pelo par devedor→credor; um acerto que quite
 * dívida simplificada via terceiro não marca as despesas originais.
 */
export function buildTeamShareStatus(expenses: TeamExpenseEntry[]): Map<string, TeamShareStatus[]> {
    const pairKey = (from: string, to: string) => `${from}>${to}`;
    const settledCents = new Map<string, number>();
    expenses
        // Acerto pendente ainda não moveu dinheiro: não quita parte.
        .filter((entry) => entry.kind === "settlement" && entry.fromMemberId && entry.status === "paid")
        .forEach((entry) => {
            const key = pairKey(entry.fromMemberId ?? "", entry.payerId);
            settledCents.set(key, (settledCents.get(key) ?? 0) + Math.round(entry.amount * 100));
        });

    const result = new Map<string, TeamShareStatus[]>();
    [...expenses]
        .filter((entry) => entry.kind !== "settlement")
        .sort((a, b) => a.date.localeCompare(b.date) || a.transactionId.localeCompare(b.transactionId))
        .forEach((entry) => {
            const shares = entry.shares
                .filter((share) => share.memberId !== entry.payerId && share.amount > 0)
                .map((share) => {
                    // Receita: só a confirmação do repasse na própria receita conta; acertos antigos eram de despesas.
                    if (entry.kind === "income") return { memberId: share.memberId, amount: share.amount, paid: share.paid, settled: 0 };
                    const key = pairKey(share.memberId, entry.payerId);
                    const available = settledCents.get(key) ?? 0;
                    const cents = Math.round((share.paid ? share.settled : share.amount) * 100);
                    const used = Math.min(available, cents);
                    settledCents.set(key, available - used);
                    if (share.paid) return { memberId: share.memberId, amount: share.amount, paid: true, settled: share.settled };
                    const paid = used === cents;
                    return { memberId: share.memberId, amount: paid ? share.amount : (cents - used) / 100, paid, settled: used / 100 };
                });
            result.set(entry.transactionId, shares);
        });
    return result;
}

/** Pendura em cada parte ainda não confirmada o aviso de pagamento do membro, se houver. */
export function attachShareClaims(status: Map<string, TeamShareStatus[]>, expenses: TeamExpenseEntry[], claims: TeamShareClaim[]): Map<string, TeamShareStatus[]> {
    const result = new Map(status);
    expenses.forEach((expense) => {
        const shares = status.get(expense.transactionId);
        if (!shares || expense.kind !== "expense") return;
        result.set(expense.transactionId, shares.map((share) => {
            const claim = share.paid ? undefined : claims.find((item) => item.payerId === expense.payerId && item.groupId === expense.groupId && item.memberId === share.memberId);
            return claim ? { ...share, claim } : share;
        }));
    });
    return result;
}
