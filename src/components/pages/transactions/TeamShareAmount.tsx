import type { Transaction } from "../../../context/FinanceContext";
import { ownAmount, type TeamExpense } from "../../../context/finance/teamExpense";
import { useTeam } from "../../../context/team/TeamContext";
import { HoverTooltip } from "../../common/HoverTooltip";
import { formatCurrencyBRL } from "../../transactions/transactionView";

/** A minha parte na coluna de valor; o total e a divisão aparecem ao passar o mouse. */
export function TeamShareAmount({ transaction, teamExpense }: { transaction: Transaction; teamExpense: TeamExpense | undefined }) {
    const { team } = useTeam();
    // Pagamento de fatura também tem parte própria, mas não tem divisão para listar.
    const shares = teamExpense && "shares" in teamExpense ? teamExpense.shares : [];
    const total = `R$ ${formatCurrencyBRL(Math.abs(transaction.value))}`;
    const isInvoicePayment = Boolean(transaction.paymentForInvoiceId);
    const heading = transaction.type === "income" ? `Entraram ${total} na carteira` : isInvoicePayment ? `Saíram ${total} da carteira` : `Valor total ${total}`;
    const parts = shares.map((share) => {
        const name = team?.members.find((member) => member.uid === share.memberId)?.displayName.split(" ")[0] ?? "Ex-membro";
        return `${name} ${formatCurrencyBRL(ownAmount(teamExpense, transaction.value, share.memberId) ?? 0)}`;
    });
    if (isInvoicePayment) {
        const others = transaction.othersShare ?? 0;
        parts.push(`R$ ${formatCurrencyBRL(others)} pagos por ${team?.name ?? "equipe"}`);
    }

    return (
        <HoverTooltip
            className="inline-flex"
            content={<span className="block whitespace-nowrap text-left">{heading}{parts.length > 0 ? <span className="block opacity-60">{parts.join(" · ")}</span> : null}</span>}
        >
            <span className="underline decoration-dotted underline-offset-4">{formatCurrencyBRL(transaction.ownValue ?? transaction.value)}</span>
        </HoverTooltip>
    );
}
