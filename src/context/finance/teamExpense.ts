import { splitCents } from "../team/teamExpenseSplit";
import type { TransactionGroup } from "./domainTypes";

/** equal: partes iguais entre os listados; percent: value em %; fixed: value em R$ do total; team: custo 100% da equipe. */
export type TeamSplitMode = "equal" | "percent" | "fixed" | "team";

export interface TeamExpenseShare {
    memberId: string;
    value: number;
    /** Quando quem pagou confirmou que recebeu esta parte; fica na própria despesa. */
    paidAt?: string;
    /** Quanto da parte já tinha vindo por acertos quando foi confirmada; o resto foi recebido na confirmação. */
    settledAmount?: number;
}

/**
 * Vínculo de uma transação pessoal com a equipe, guardado no próprio grupo: o lado
 * pessoal (saldo/fatura) e o lado da equipe vêm da mesma linha. O Postgres valida a
 * divisão e projeta os saldos entre membros (migration 035).
 */
export type TeamExpense =
    | { /** Despesa paga ou receita recebida por um membro, dividida com a equipe. */ kind: "expense" | "income"; teamId: string; mode: TeamSplitMode; shares: TeamExpenseShare[]; /** Categoria do livro da equipe. */ categoryId: string | null; /** Status visto pela equipe quando pago no cartão (o pessoal segue a fatura). */ teamStatus?: "paid" | "pending"; /** Observação visível para a equipe. */ note?: string }
    | { kind: "settlement"; teamId: string; fromMemberId: string }
    /** Repasse ou reembolso: move dinheiro entre a minha carteira e a equipe, sem ser receita nem despesa. */
    | { kind: "repayment"; teamId: string };

function parseShares(value: unknown): TeamExpenseShare[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item): TeamExpenseShare[] => {
        const amount = Number(item?.value);
        if (typeof item?.memberId !== "string" || !Number.isFinite(amount)) return [];
        const settledAmount = Number(item.settledAmount);
        return [{ memberId: item.memberId, value: amount, ...(typeof item.paidAt === "string" ? { paidAt: item.paidAt } : {}), ...(settledAmount > 0 ? { settledAmount } : {}) }];
    });
}

/** Ordem de chaves fixa: o jsonb reordena e o delta de sync compara valores serializados. */
export function buildTeamExpense(value: TeamExpense): TeamExpense {
    if (value.kind === "repayment") return { kind: "repayment", teamId: value.teamId };
    return value.kind !== "settlement"
        ? { kind: value.kind, teamId: value.teamId, mode: value.mode, shares: value.shares.map((share) => ({ memberId: share.memberId, value: share.value, ...(share.paidAt ? { paidAt: share.paidAt } : {}), ...(share.settledAmount ? { settledAmount: share.settledAmount } : {}) })), categoryId: value.categoryId, ...(value.teamStatus ? { teamStatus: value.teamStatus } : {}), ...(value.note ? { note: value.note } : {}) }
        : { kind: "settlement", teamId: value.teamId, fromMemberId: value.fromMemberId };
}

export function parseTeamExpense(value: unknown): Pick<TransactionGroup, "teamExpense"> {
    if (typeof value !== "object" || value === null) return {};
    const raw = value as Record<string, unknown>;
    if (typeof raw.teamId !== "string") return {};
    if (raw.kind === "repayment") return { teamExpense: buildTeamExpense({ kind: "repayment", teamId: raw.teamId }) };
    if (raw.kind === "settlement" && typeof raw.fromMemberId === "string") {
        return { teamExpense: buildTeamExpense({ kind: "settlement", teamId: raw.teamId, fromMemberId: raw.fromMemberId }) };
    }
    if ((raw.kind === "expense" || raw.kind === "income") && (raw.mode === "equal" || raw.mode === "percent" || raw.mode === "fixed" || raw.mode === "team")) {
        const categoryId = typeof raw.categoryId === "string" ? raw.categoryId : null;
        const teamStatus = raw.teamStatus === "paid" || raw.teamStatus === "pending" ? raw.teamStatus : undefined;
        const note = typeof raw.note === "string" && raw.note.trim() ? raw.note : undefined;
        return { teamExpense: buildTeamExpense({ kind: raw.kind, teamId: raw.teamId, mode: raw.mode, shares: parseShares(raw.shares), categoryId, teamStatus, note }) };
    }
    return {};
}

/** Despesa ou receita com divisão (não um acerto antigo). */
export function isTeamSplitEntry(value: { kind: string } | undefined | null): boolean {
    return value?.kind === "expense" || value?.kind === "income";
}

export function isTeamSettlement(group: Pick<TransactionGroup, "teamExpense"> | undefined): boolean {
    return group?.teamExpense?.kind === "settlement";
}

/**
 * Quanto do lançamento é receita ou despesa de quem registrou. undefined: o valor todo.
 * Repasse, reembolso e acerto valem zero; numa divisão, vale só a própria parte.
 */
export function ownAmount(teamExpense: TeamExpense | undefined, amount: number, userId: string | undefined): number | undefined {
    if (!teamExpense) return undefined;
    if (teamExpense.kind === "repayment" || teamExpense.kind === "settlement") return 0;
    const { mode, shares } = teamExpense;
    if (!userId || mode === "team" || shares.length === 0) return undefined;
    const parts = splitCents(Math.abs(amount), shares.map((share) => (mode === "equal" ? 1 : share.value)));
    return parts[shares.findIndex((share) => share.memberId === userId)] ?? 0;
}

/** Valor que entra nos totais de receita e despesa. Saldo e extrato usam sempre `value`. */
export function countedValue(transaction: { value: number; ownValue?: number }): number {
    return transaction.ownValue ?? transaction.value;
}

/**
 * Partes em aberto de um membro que um repasse (kind "income") ou reembolso (kind "expense")
 * cobre, da mais antiga para a mais nova; só partes inteiras.
 * ponytail: ignora parcelas e recorrentes (paidAt vale para o grupo todo) e settledAmount.
 */
export function settleShares<T extends { id: string; groupId: string; value: number; date: string; status: string }>(
    transactions: T[],
    groups: { id: string; teamExpense?: TeamExpense }[],
    { teamId, userId, memberId, kind, amount, paidAt }: { teamId: string; userId: string; memberId: string; kind: "expense" | "income"; amount: number; paidAt: string },
) {
    const groupsById = new Map(groups.map((group) => [group.id, group]));
    const perGroup = new Map<string, number>();
    for (const transaction of transactions) perGroup.set(transaction.groupId, (perGroup.get(transaction.groupId) ?? 0) + 1);

    let left = Math.round(amount * 100);
    return [...transactions]
        .sort((a, b) => a.date.localeCompare(b.date))
        .flatMap((transaction) => {
            const teamExpense = groupsById.get(transaction.groupId)?.teamExpense;
            if (!teamExpense || !("shares" in teamExpense) || teamExpense.kind !== kind || teamExpense.teamId !== teamId) return [];
            if (perGroup.get(transaction.groupId) !== 1 || transaction.status === "cancelled" || transaction.status === "skipped") return [];
            // Receita ainda não recebida não tem o que repassar.
            if (kind === "income" && transaction.status !== "paid") return [];
            const share = teamExpense.shares.find((item) => item.memberId === memberId);
            if (!share || share.paidAt || memberId === userId) return [];
            const cents = Math.round((ownAmount(teamExpense, transaction.value, memberId) ?? 0) * 100);
            if (cents <= 0 || cents > left) return [];
            left -= cents;
            const shares = teamExpense.shares.map((item) => (item.memberId === memberId ? { ...item, paidAt } : item));
            return [{ transaction, teamExpense: { ...teamExpense, shares } }];
        });
}

/** Fração de cada fatura que é minha; só as faturas com compra dividida aparecem. */
export function invoiceOwnRatios(purchases: { invoiceId?: string | null; value: number; ownValue?: number; status: string }[]): Map<string, number> {
    const totals = new Map<string, { full: number; own: number }>();
    for (const purchase of purchases) {
        if (!purchase.invoiceId || purchase.status === "cancelled" || purchase.status === "skipped") continue;
        const total = totals.get(purchase.invoiceId) ?? { full: 0, own: 0 };
        total.full += Math.abs(purchase.value);
        total.own += Math.abs(countedValue(purchase));
        totals.set(purchase.invoiceId, total);
    }
    return new Map([...totals].filter(([, total]) => total.full - total.own > 0.001).map(([id, total]) => [id, total.own / total.full]));
}
