import { useMemo } from "react";
import { useFinanceSession } from "../../../context/FinanceContext";
import { attachShareClaims, buildTeamShareStatus } from "../../../context/team/teamShareStatus";
import type { TeamExpenseEntry, TeamShareClaim, TeamSummary } from "../../../context/teamTypes";
import { useTeamExpenses } from "../../pages/team/useTeamExpenses";

export interface TeamClaimNotice {
    expense: TeamExpenseEntry;
    claim: TeamShareClaim;
    amount: number;
    memberName: string;
}

/** Parte minha numa despesa de outro membro que ainda não paguei nem avisei. */
export interface TeamOwedNotice {
    expense: TeamExpenseEntry;
    amount: number;
    payerName: string;
}

/**
 * Notificações da equipe: avisos de pagamento nas despesas que eu criei (falta
 * confirmar ou recusar) e partes que eu devo e ainda não avisei que paguei.
 */
export function useTeamClaimNotices(team: TeamSummary | null): { received: TeamClaimNotice[]; owed: TeamOwedNotice[] } {
    const { user } = useFinanceSession();
    const { view } = useTeamExpenses(team?.id ?? "");
    return useMemo(() => {
        if (!team || !user) return { received: [], owed: [] };
        const nameOf = (memberId: string) => team.members.find((member) => member.uid === memberId)?.displayName ?? "Ex-membro";
        const status = attachShareClaims(buildTeamShareStatus(view.expenses), view.expenses, view.claims);
        const received = view.expenses
            .filter((expense) => expense.payerId === user?.uid)
            .flatMap((expense) => (status.get(expense.transactionId) ?? []).flatMap((share) => share.claim ? [{
                expense,
                claim: share.claim,
                amount: share.amount,
                memberName: nameOf(share.memberId),
            }] : []))
            .sort((a, b) => b.claim.createdAt.localeCompare(a.claim.createdAt));
        const owed = view.expenses
            .filter((expense) => expense.kind === "expense" && expense.payerId !== user.uid)
            .flatMap((expense) => {
                const mine = status.get(expense.transactionId)?.find((share) => share.memberId === user.uid);
                return mine && !mine.paid && !mine.claim ? [{ expense, amount: mine.amount, payerName: nameOf(expense.payerId) }] : [];
            })
            .sort((a, b) => b.expense.date.localeCompare(a.expense.date));
        return { received, owed };
    }, [team, user, view.claims, view.expenses]);
}
