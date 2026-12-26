import { useFinanceActions, useFinanceBeneficiaries, useFinanceSession, useFinanceTransactionGroups, useFinanceTransactions } from "../../context/FinanceContext";
import { createId } from "../../context/finance/helpers";
import { settleShares } from "../../context/finance/teamExpense";
import { findTeamBeneficiary, syncedTeamBeneficiary, teamBeneficiaryId } from "../../context/team/teamBeneficiary";
import type { TeamSummary } from "../../context/teamTypes";

export interface TeamRepaymentInput {
    team: TeamSummary;
    memberId: string;
    /** Pago a um membro (sai da carteira) ou recebido dele. */
    direction: "pay" | "receive";
    amount: number;
    walletId: string;
    date: string;
    status: "paid" | "pending";
    title: string;
    tagIds: string[];
    transactionId: string;
}

/** Grava o repasse/reembolso e quita as partes que o valor cobre. */
export function useTeamTransfer() {
    const { addTransaction, addBeneficiary, updateTransaction } = useFinanceActions();
    const { user } = useFinanceSession();
    const beneficiaries = useFinanceBeneficiaries();
    const groups = useFinanceTransactionGroups();
    // Período amplo: a parte em aberto pode ser de qualquer mês.
    const transactions = useFinanceTransactions({ startDate: "2000-01-01", endDate: "2100-12-31" });

    return async ({ team, memberId, direction, amount, walletId, date, status, title, tagIds, transactionId }: TeamRepaymentInput) => {
        const existing = findTeamBeneficiary(beneficiaries, team);
        const synced = syncedTeamBeneficiary(existing, team);
        if (synced) await addBeneficiary(synced);

        await addTransaction({
            id: transactionId || createId("tx"),
            type: direction === "pay" ? "spending" : "income",
            value: direction === "pay" ? -amount : amount,
            date,
            inWallet: walletId,
            paymentMethod: "wallet",
            creditCardId: null,
            categoryId: null,
            beneficiaryId: synced?.id ?? existing?.id ?? teamBeneficiaryId(team.id),
            tagIds,
            description: title,
            status,
            transactionMode: "single",
            installmentCount: null,
            recurrenceRule: null,
            recurrenceEndDate: null,
            teamExpense: { kind: "repayment", teamId: team.id },
        });

        if (status !== "paid" || !user) return;
        const settled = settleShares(transactions.filter((item) => !item.isProjected), groups, {
            teamId: team.id,
            userId: user.uid,
            memberId,
            kind: direction === "pay" ? "income" : "expense",
            amount,
            paidAt: new Date().toISOString(),
        });
        for (const { transaction, teamExpense } of settled) {
            await updateTransaction({ transaction, draft: { teamExpense }, scope: "single" });
        }
    };
}
