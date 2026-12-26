import { Users } from "lucide-react";
import { useCallback } from "react";
import { useFinanceSession } from "../../context/FinanceContext";
import { useTeam } from "../../context/team/TeamContext";
import { useCachedTeamExpenses } from "../../context/team/teamExpensesCache";
import type { TeamExpenseEntry, TeamExpensesView } from "../../context/teamTypes";

/** Despesa ou receita da equipe ligada a esta transação pessoal (aviso de pagamento/recebimento da parte). */
// O aviso guarda só o grupo; em parcelas/recorrências a ocorrência é a do mês da transação pessoal (ou a mais próxima).
export function findTeamEntryOfPayment(view: Pick<TeamExpensesView, "claims" | "expenses"> | undefined, transactionId: string, memberId: string | undefined, date?: string): TeamExpenseEntry | undefined {
    const claim = view?.claims.find((item) => item.paymentTransactionId === transactionId && item.memberId === memberId);
    if (!claim || !view) return undefined;
    const entries = view.expenses.filter((item) => item.payerId === claim.payerId && item.groupId === claim.groupId && item.kind !== "settlement");
    if (!date) return entries[0];
    const distance = (item: TeamExpenseEntry) => (item.date.slice(0, 7) === date.slice(0, 7) ? 0 : 1) * 1e13 + Math.abs(Date.parse(item.date) - Date.parse(date));
    return entries.reduce<TeamExpenseEntry | undefined>((best, item) => (!best || distance(item) < distance(best) ? item : best), undefined);
}

/** Sem `date` devolve qualquer ocorrência do grupo (serve para saber se há vínculo). */
export function useTeamPaymentExpenseOf(): (transactionId: string, date?: string) => TeamExpenseEntry | undefined {
    const { team } = useTeam();
    const { user } = useFinanceSession();
    const view = useCachedTeamExpenses(team?.id);
    return useCallback((transactionId: string, date?: string) => findTeamEntryOfPayment(view, transactionId, user?.uid, date), [user?.uid, view]);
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
