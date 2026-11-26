import { Goal } from "lucide-react";
import { goalIdOfTransaction } from "../../context/finance/goals/goalCompletion";
import { useFinanceWishItems } from "../../context/finance/hooks";
import { usePage } from "../../context/PageContext";

/** Ícone da meta da transação (marcada ou concluída por ela); leva para a página de Metas. */
export function TransactionGoalLink({ transaction }: { transaction: { id: string; goalId?: string | null } }) {
    const { goToPage } = usePage();
    const goals = useFinanceWishItems();
    if (!goalIdOfTransaction(transaction, goals)) return null;
    return (
        <button
            type="button"
            title="Ver meta"
            aria-label="Ver meta"
            onClick={(event) => {
                event.stopPropagation();
                goToPage("goals");
            }}
            className="inline-flex shrink-0 rounded text-sky-300/80 outline-none transition-colors hover:text-sky-200 focus-visible:ring-1 focus-visible:ring-white/40"
        >
            <Goal size={13} />
        </button>
    );
}
