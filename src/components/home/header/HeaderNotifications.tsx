import { Bell, CheckCircle2, Goal, HandCoins, ReceiptText, TriangleAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFinanceGoalBalances, useFinanceTransactions, useFinanceWallets, useFinanceWishItems } from "../../../context/FinanceContext";
import { diffGoalDeductions, type GoalDeductionNotice } from "../../../context/finance/goals/goalDeductionNotices";
import type { GoalBalance } from "../../../context/finance/domainTypes";
import { getMonthKeyFromDateValue } from "../../../context/financeTypes";
import { buildTransactionLink, usePage } from "../../../context/PageContext";
import { useTeam } from "../../../context/team/TeamContext";
import { useAttentionAlerts } from "../../pages/home/useAttentionAlerts";
import { parseAppDate } from "../../../lib/localDate";
import { formatCurrencyBRL } from "../../transactions/transactionView";
import { useTeamClaimNotices } from "./useTeamClaimNotices";

export function HeaderNotifications() {
    const { goToPage } = usePage();
    const transactions = useFinanceTransactions();
    const { overdueNonCardSpendings, overdueInvoices } = useAttentionAlerts(transactions);
    const goalNotices = useGoalDeductionNotices();
    const goals = useFinanceWishItems();
    const wallets = useFinanceWallets();
    const goalBalances = useFinanceGoalBalances();
    const navigate = useNavigate();
    const { team } = useTeam();
    const { received: claimNotices, owed: owedNotices } = useTeamClaimNotices(team);
    // O link da despesa abre o modal dela na página da equipe (comprovante ou aviso recebido).
    const openTeamExpense = (expense: { transactionId: string; date: string }) => {
        const link = new URL(buildTransactionLink({ id: expense.transactionId, date: expense.date, type: "spending" }, true));
        navigate(`${link.pathname}${link.search}`);
    };
    const alertCount = overdueNonCardSpendings.length + overdueInvoices.length + goalNotices.notices.length + claimNotices.length + owedNotices.length;
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isOpen) {
            return undefined;
        }

        function handleClickOutside(event: MouseEvent) {
            if (!menuRef.current?.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setIsOpen(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen]);

    function go(open: () => void) {
        setIsOpen(false);
        open();
    }

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                onClick={() => setIsOpen((current) => !current)}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={alertCount > 0 ? `Notificações (${alertCount})` : "Notificações"}
                className="relative -mx-1 flex h-10 w-8 shrink-0 items-center justify-center rounded-[12px] text-white/50 transition-colors hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
                <Bell size={20} />
                {alertCount > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold tabular-nums leading-none text-accent-fg">
                        {alertCount > 99 ? "+99" : alertCount}
                    </span>
                ) : null}
            </button>

            {isOpen ? (
                <div
                    role="dialog"
                    aria-label="Notificações"
                    className="absolute right-0 top-[calc(100%+10px)] z-30 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-white/[0.1] bg-neutral-950 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.9)]"
                >
                    <div className="flex items-baseline justify-between border-b border-white/[0.06] px-4 py-3">
                        <p className="text-sm font-medium text-white">Notificações</p>
                        {alertCount > 0 ? <span className="text-xs tabular-nums text-neutral-500">{alertCount === 1 ? "1 aviso" : `${alertCount} avisos`}</span> : null}
                    </div>
                    {alertCount < 1 ? (
                        <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                            <CheckCircle2 size={22} className="text-emerald-400/70" />
                            <p className="text-sm text-neutral-400">Nenhuma conta ou fatura atrasada.</p>
                        </div>
                    ) : (
                        <ul className="max-h-[60vh] divide-y divide-white/[0.05] overflow-y-auto">
                            {owedNotices.map(({ expense, amount, payerName }) => (
                                <NotificationItem
                                    key={`owed-${expense.transactionId}`}
                                    accent="bg-violet-400"
                                    icon={<HandCoins size={15} className="text-violet-300" />}
                                    title={`Sua parte de ${expense.title || "uma despesa"} para ${payerName.split(" ")[0]}`}
                                    amount={amount}
                                    actionLabel="Enviar comprovante"
                                    onClick={() => go(() => openTeamExpense(expense))}
                                />
                            ))}
                            {claimNotices.map(({ expense, claim, amount, memberName }) => (
                                <NotificationItem
                                    key={`claim-${claim.groupId}-${claim.memberId}`}
                                    accent="bg-amber-300"
                                    icon={<HandCoins size={15} className="text-amber-200" />}
                                    title={`${memberName.split(" ")[0]} avisou que pagou a parte de ${expense.title || "uma despesa"}`}
                                    amount={amount}
                                    actionLabel="Ver pagamento"
                                    onClick={() =>
                                        go(() => openTeamExpense(expense))
                                    }
                                />
                            ))}
                            {goalNotices.notices.map((notice) => {
                                const goal = goals.find((item) => item.id === notice.goalId);
                                const deductedIn = goalBalances.get(notice.goalId)?.wallets.find((item) => item.deducted > 0)?.walletId;
                                const walletName = wallets.find((wallet) => wallet.id === deductedIn)?.name ?? "carteira";
                                return (
                                    <NotificationItem
                                        key={`goal-${notice.goalId}`}
                                        accent="bg-sky-400"
                                        icon={<Goal size={15} className="text-sky-300" />}
                                        title={`R$ ${formatCurrencyBRL(notice.amount)} saíram de ${goal?.description || "uma meta"}: uma saída da ${walletName} passou do saldo livre`}
                                        actionLabel="Marcar a saída"
                                        onClick={() =>
                                            go(() => {
                                                goalNotices.dismiss(notice.goalId);
                                                goToPage("transactions", { page: "transactions", tab: "spending" });
                                            })
                                        }
                                    />
                                );
                            })}
                            {overdueNonCardSpendings.map((transaction) => (
                                <NotificationItem
                                    key={transaction.id}
                                    accent="bg-rose-400"
                                    icon={<TriangleAlert size={15} className="text-rose-300" />}
                                    title={transaction.description || "Sem descrição"}
                                    detail={`Conta atrasada desde ${formatDueDate(transaction.date)}`}
                                    amount={transaction.value}
                                    onClick={() =>
                                        go(() =>
                                            goToPage("transactions", {
                                                page: "transactions",
                                                tab: "spending",
                                                selectedMonth: getMonthKeyFromDateValue(transaction.date),
                                                highlightTransactionId: transaction.id,
                                            }),
                                        )
                                    }
                                />
                            ))}
                            {overdueInvoices.map((invoice) => (
                                <NotificationItem
                                    key={invoice.invoiceId}
                                    accent="bg-amber-300"
                                    icon={<ReceiptText size={15} className="text-amber-200" />}
                                    title={`Fatura de ${formatMonthName(invoice.selectedMonth)}`}
                                    detail={`Fatura do ${invoice.cardName} vencida em ${formatDueDate(invoice.dueDate)}`}
                                    amount={invoice.openAmount}
                                    onClick={() =>
                                        go(() => goToPage("statement", { page: "statement", selectedCardId: invoice.cardId, selectedMonth: invoice.selectedMonth }))
                                    }
                                />
                            ))}
                        </ul>
                    )}
                </div>
            ) : null}
        </div>
    );
}

interface NotificationItemProps {
    accent: string;
    icon: ReactNode;
    title: string;
    detail?: string;
    amount?: number;
    /** Ação visível sob o texto, no lugar do detalhe. */
    actionLabel?: string;
    onClick: () => void;
}

function NotificationItem({ accent, icon, title, detail, amount, actionLabel, onClick }: NotificationItemProps) {
    return (
        <li>
            <button
                type="button"
                onClick={onClick}
                className="relative flex w-full gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06]"
            >
                <span aria-hidden className={`absolute inset-y-3 left-0 w-0.5 rounded-r ${accent}`} />
                <span className="mt-0.5 shrink-0">{icon}</span>
                <span className="min-w-0 flex-1">
                    <span className={`block text-sm text-white ${actionLabel ? "" : "truncate"}`}>{title}</span>
                    {detail ? <span className="mt-0.5 block truncate text-xs text-neutral-500">{detail}</span> : null}
                    {actionLabel ? <span className="mt-1 block text-xs font-medium text-sky-300 underline-offset-2 hover:underline">{actionLabel}</span> : null}
                </span>
                {amount !== undefined ? <span className="shrink-0 text-sm tabular-nums text-white/80">R$ {formatCurrencyBRL(amount)}</span> : null}
            </button>
        </li>
    );
}

function formatDueDate(dateValue: string): string {
    return parseAppDate(dateValue)?.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) ?? dateValue;
}

function formatMonthName(monthKey: string): string {
    const [year, month] = monthKey.split("-").map(Number);
    const name = new Date(year, month - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
    return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Compara as `goal_balances` de cada revisão recebida com a anterior e acumula as deduções novas. */
function useGoalDeductionNotices() {
    const goalBalances = useFinanceGoalBalances();
    const previousRef = useRef<Map<string, GoalBalance> | null>(null);
    const [notices, setNotices] = useState<GoalDeductionNotice[]>([]);

    useEffect(() => {
        const previous = previousRef.current;
        previousRef.current = goalBalances;
        // A primeira carga (ou um mapa ainda vazio do boot) é só a base, não um aviso.
        if (!previous || previous.size === 0) return;
        const fresh = diffGoalDeductions(previous, goalBalances);
        if (fresh.length === 0) return;
        setNotices((current) => {
            const byGoal = new Map(current.map((notice) => [notice.goalId, notice.amount]));
            for (const notice of fresh) byGoal.set(notice.goalId, (byGoal.get(notice.goalId) ?? 0) + notice.amount);
            return Array.from(byGoal, ([goalId, amount]) => ({ goalId, amount }));
        });
    }, [goalBalances]);

    // Se a saída foi marcada depois, a dedução some no servidor e o aviso também.
    const visible = notices.filter((notice) => (goalBalances.get(notice.goalId)?.autoDeducted ?? 0) > 0);
    const dismiss = (goalId: string) => setNotices((current) => current.filter((notice) => notice.goalId !== goalId));
    return { notices: visible, dismiss };
}
