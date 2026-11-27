import { Users } from "lucide-react";
import { useCallback } from "react";
import { useFinanceSession } from "../../context/FinanceContext";
import { useTeam } from "../../context/team/TeamContext";
import { useCachedTeamExpenses } from "../../context/team/teamExpensesCache";
import type { TeamExpenseEntry } from "../../context/teamTypes";

/** Despesa da equipe que esta transação pessoal pagou (aviso de pagamento ligado a ela). */
export function useTeamPaymentExpenseOf(): (transactionId: string) => TeamExpenseEntry | undefined {
    const { team } = useTeam();
    const { user } = useFinanceSession();
    const view = useCachedTeamExpenses(team?.id);
    return useCallback((transactionId: string) => {
        const claim = view?.claims.find((item) => item.paymentTransactionId === transactionId && item.memberId === user?.uid);
        return claim ? view?.expenses.find((item) => item.payerId === claim.payerId && item.groupId === claim.groupId && item.kind === "expense") : undefined;
    }, [user?.uid, view]);
}

/** Marca a transação pessoal que pagou uma parte na equipe; o caminho até ela fica no menu de contexto. */
export function TransactionTeamPaymentLink({ transactionId }: { transactionId: string }) {
    const expense = useTeamPaymentExpenseOf()(transactionId);
    if (!expense) return null;
    return (
        <span className="inline-flex shrink-0 text-sky-300/80" role="img" title="Transação de equipe" aria-label="Transação de equipe">
            <Users size={13} />
        </span>
    );
}
