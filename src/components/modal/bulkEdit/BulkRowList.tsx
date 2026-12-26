import type { ReactNode } from "react";
import type { Transaction } from "../../../context/FinanceContext";
import { pluralTransactions } from "./bulkEditSummary";

const VISIBLE_ROWS = 4;

interface BulkRowListProps {
    transactions: Transaction[];
    /** Altura de quatro linhas (classe max-h-*); o resto rola. */
    heightClassName: string;
    /** Complemento de "Mais N transações". */
    moreSuffix?: string;
    renderRow: (transaction: Transaction) => ReactNode;
}

export function BulkRowList({ transactions, heightClassName, moreSuffix = "", renderRow }: BulkRowListProps) {
    const hidden = transactions.length - VISIBLE_ROWS;
    return (
        <div className="shrink-0 border-t border-white/[0.08] text-[13px]">
            <ul aria-label="Transações selecionadas" tabIndex={hidden > 0 ? 0 : undefined} className={`elegant-scrollbar divide-y divide-white/[0.08] overflow-y-auto ${heightClassName}`}>
                {transactions.map((transaction) => (
                    <li key={transaction.id}>{renderRow(transaction)}</li>
                ))}
            </ul>
            {hidden > 0 ? (
                <p className="border-t border-white/[0.08] pt-2 text-xs text-white/55">
                    Mais {pluralTransactions(hidden)}
                    {moreSuffix}
                </p>
            ) : null}
        </div>
    );
}
