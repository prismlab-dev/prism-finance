import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowDownLeft, ArrowDownRight, ArrowRightLeft, ArrowUpRight, CalendarClock, CreditCard as CreditCardIcon, FlaskConical, Gift, Goal, PieChart, type LucideIcon } from "lucide-react";
import type { CreditCard, CreditCardInvoice, Transaction } from "../../../context/FinanceContext";
import { getMonthKeyFromDateValue } from "../../../context/financeTypes";
import { parseAppDate } from "../../../lib/localDate";
import { countedInheritedItems, getInheritedTable, type PlanningTableId } from "./planningTables";
import type { GoalProjectionItem, IncomeItem, InheritedExpenseItem, ItemIconTone, MonthProjection, SimulatedExpenseItem, SimulatedIncomeItem } from "./planningTimelineTypes";
import { countedBudgetSpent, roundToCents } from "./planningTimelineUtils";

/** O que a linha representa: decide o que o clique e o menu de contexto fazem. */
export type PlanningRowTarget =
    | { itemType: "income"; variant: "normal"; item: IncomeItem }
    | { itemType: "income"; variant: "projected"; item: SimulatedIncomeItem }
    | { itemType: "expense"; variant: "normal"; item: InheritedExpenseItem }
    | { itemType: "expense"; variant: "projected"; item: SimulatedExpenseItem }
    | { itemType: "wishlist"; item: GoalProjectionItem }
    | { itemType: "budget"; budgetId: string };

export interface PlanningBudgetVisual {
    iconName: string;
    color: string | null;
}

export interface PlanningBoardBudget extends PlanningBudgetVisual {
    budgetId: string;
    label: string;
    cap: number;
    active: boolean;
    /** Despesas do orçamento no mês. */
    spending: Transaction[];
}

export interface PlanningRowBadge extends PlanningBudgetVisual {
    title: string;
    /** Sem contagem, o selo mostra o ícone do orçamento. */
    count?: number;
}

/** Anel no ícone: `segmented` divide em parcelas. */
export interface PlanningRowRing {
    done: number;
    total: number;
    segmented?: boolean;
    color: string;
}

/** O que as linhas mostram além do mês projetado. */
export interface PlanningBoardExtras {
    installmentsByTransactionId: Map<string, { done: number; total: number }>;
    goalPercentById: Map<string, number>;
    cardByInvoiceId: Map<string, { usedPercent: number | null }>;
    /** "Origem → destino" de cada transferência. */
    routeByTransactionId: Map<string, string>;
}

export interface PlanningBoardRow {
    key: string;
    label: string;
    meta?: string;
    /** Orçamento: a segunda linha vira "gasto X de Y". */
    budgetUse?: { spent: number; cap: number };
    amount: number;
    /** A linha soma no sentido contrário ao da tabela (receita simulada). */
    isCredit?: boolean;
    /** `amount` tem sinal próprio: entra (+) ou sai (−). */
    signed?: boolean;
    /** Fora da conta por natureza: transferência entre carteiras. */
    muted?: boolean;
    active: boolean;
    /** Linha só de exibição: sem marcador e sem clique (fatura movida, projeções desligadas). */
    canToggle: boolean;
    tone: ItemIconTone;
    iconName: string | null;
    icon?: LucideIcon;
    color?: string;
    badge?: PlanningRowBadge;
    ring?: PlanningRowRing;
    /** Fatura: o ícone vira um mini cartão. */
    miniCard?: boolean;
    /** Terceira linha, abaixo do `meta`. */
    detail?: string;
    target: PlanningRowTarget;
}

export interface PlanningBoardTable {
    id: PlanningTableId;
    title: string;
    addLabel: string;
    tone: ItemIconTone;
    icon: LucideIcon;
    /** Ícone do título: mais vivo que a cor das barras. */
    iconClassName: string;
    /** Cor da tabela no resumo do mês. */
    colorClassName: string;
    ignored: boolean;
    total: number;
    activeCount: number;
    count: number;
    rows: PlanningBoardRow[];
    /** Substitui a contagem "N de M na conta". */
    caption?: string;
    /** Transferências: o total é líquido; o resumo precisa das duas pontas. */
    flow?: { in: number; out: number };
}

const TABLE_CONFIG: Record<PlanningTableId, { title: string; addLabel: string; tone: ItemIconTone; colorClassName: string; icon: LucideIcon; iconClassName: string }> = {
    income: { title: "Receita", addLabel: "Nova receita", tone: "income", colorClassName: "bg-emerald-400", icon: ArrowUpRight, iconClassName: "text-emerald-400" },
    budgets: { title: "Orçamentos", addLabel: "Novo orçamento", tone: "expense", colorClassName: "bg-amber-400", icon: PieChart, iconClassName: "text-amber-400" },
    expense: { title: "Despesa", addLabel: "Nova despesa", tone: "expense", colorClassName: "bg-red-400", icon: ArrowDownLeft, iconClassName: "text-red-400" },
    invoice: { title: "Fatura", addLabel: "Lançar no cartão", tone: "expense", colorClassName: "bg-violet-400", icon: CreditCardIcon, iconClassName: "text-violet-400" },
    goals: { title: "Metas", addLabel: "Nova meta", tone: "wishlist", colorClassName: "bg-pink-400", icon: Goal, iconClassName: "text-pink-400" },
    simulations: { title: "Simulações", addLabel: "Nova simulação", tone: "simulation", colorClassName: "bg-teal-400", icon: FlaskConical, iconClassName: "text-teal-400" },
    transfers: { title: "Transferências", addLabel: "Nova transferência", tone: "neutral", colorClassName: "bg-sky-400", icon: ArrowRightLeft, iconClassName: "text-sky-400" },
};

function dayMeta(day: number | undefined, prefix: string): string | undefined {
    return day ? `${prefix} ${day}` : undefined;
}

function installmentRing(installment: { done: number; total: number } | undefined, color: string): PlanningRowRing | undefined {
    return installment ? { ...installment, segmented: true, color } : undefined;
}

function joinMeta(...parts: (string | undefined)[]): string | undefined {
    return parts.filter(Boolean).join(", ") || undefined;
}

function buildInheritedRow(item: InheritedExpenseItem, badgeByTransactionId: Map<string, PlanningRowBadge>, extras: PlanningBoardExtras): PlanningBoardRow {
    const isInvoice = item.source === "invoice";
    const installment = item.transactionId ? extras.installmentsByTransactionId.get(item.transactionId) : undefined;
    const usedPercent = item.invoiceId ? extras.cardByInvoiceId.get(item.invoiceId)?.usedPercent : undefined;
    return {
        key: item.id,
        label: item.label,
        meta: joinMeta(dayMeta(item.day, isInvoice ? "vence dia" : "dia"), installment && `parcela ${installment.done} de ${installment.total}`),
        detail: isInvoice && usedPercent != null ? `${usedPercent}% do limite usado` : undefined,
        miniCard: isInvoice && !item.movedToMonthKey,
        ring: installmentRing(installment, "var(--color-red-300)"),
        amount: item.amount,
        active: !item.isDisabled,
        canToggle: !item.movedToMonthKey,
        tone: "expense",
        iconName: item.iconName,
        icon: item.movedToMonthKey ? CalendarClock : isInvoice ? CreditCardIcon : undefined,
        badge: item.transactionId ? badgeByTransactionId.get(item.transactionId) : undefined,
        target: { itemType: "expense", variant: "normal", item },
    };
}

function buildTransferRows(month: MonthProjection, extras: PlanningBoardExtras): PlanningBoardRow[] {
    const route = (transactionId: string | undefined) => (transactionId ? extras.routeByTransactionId.get(transactionId) : undefined);
    const row = (key: string, label: string, transactionId: string | undefined) => ({ key, label, meta: route(transactionId), color: "var(--color-sky-400)", iconName: null, signed: true, canToggle: true });

    return [
        ...month.incomeItems.filter((item) => item.source === "transfer").map((item): PlanningBoardRow => ({
            ...row(item.id, item.label, item.transactionId),
            amount: item.amount,
            active: !item.isDisabled,
            tone: "income",
            icon: ArrowDownLeft,
            target: { itemType: "income", variant: "normal", item },
        })),
        ...month.inheritedItems.filter((item) => item.source === "transfer").map((item): PlanningBoardRow => ({
            ...row(item.id, item.label, item.transactionId),
            amount: -item.amount,
            active: !item.isDisabled,
            tone: "expense",
            icon: ArrowUpRight,
            target: { itemType: "expense", variant: "normal", item },
        })),
        ...month.internalTransferItems.map((item): PlanningBoardRow => ({
            key: item.id,
            label: item.label,
            meta: route(item.transactionId),
            amount: item.amount,
            active: true,
            canToggle: false,
            muted: true,
            tone: "neutral",
            iconName: null,
            icon: ArrowRightLeft,
            target: { itemType: "expense", variant: "normal", item },
        })),
    ];
}

function getBadgeByTransactionId(budgets: PlanningBoardBudget[]): Map<string, PlanningRowBadge> {
    const badges = new Map<string, PlanningRowBadge>();
    for (const budget of budgets) {
        for (const transaction of budget.spending) {
            if (!badges.has(transaction.id)) badges.set(transaction.id, { iconName: budget.iconName, color: budget.color, title: `Orçamento ${budget.label}` });
        }
    }
    return badges;
}

export interface PlanningCardColumn {
    table: PlanningBoardTable;
    /** A fatura do mês na conta; é ela que o título liga e desliga. */
    invoiceRow?: PlanningBoardRow;
}

/** Com um cartão só, a coluna Fatura vira o cartão: as compras são só leitura. */
export function buildCardColumn(input: {
    month: MonthProjection;
    invoiceTable: PlanningBoardTable;
    card: CreditCard;
    invoices: CreditCardInvoice[];
    invoiceMonthOverrides: Record<string, string>;
    transactions: Transaction[];
    budgets: PlanningBoardBudget[];
    extras: PlanningBoardExtras;
}): PlanningCardColumn {
    const { month, invoiceTable, card, invoices, invoiceMonthOverrides, transactions, budgets, extras } = input;
    const cardInvoices = invoices.filter((invoice) => invoice.creditCardId === card.id);
    const monthInvoices = cardInvoices.filter((invoice) => (invoiceMonthOverrides[invoice.id] ?? getMonthKeyFromDateValue(invoice.dueDate)) === month.monthKey);
    const invoiceIds = new Set(monthInvoices.map((invoice) => invoice.id));
    const badges = getBadgeByTransactionId(budgets);
    const invoiceRow = invoiceTable.rows.find((row) => row.canToggle) ?? invoiceTable.rows.find((row) => row.target.itemType === "expense" && row.target.variant === "normal" && !row.target.item.movedToMonthKey);
    const ignored = invoiceTable.ignored || (invoiceRow ? !invoiceRow.active : false);

    const purchases = transactions
        .filter((transaction) => transaction.paymentMethod === "credit_card" && transaction.type === "spending" && transaction.status !== "cancelled" && !!transaction.invoiceId && invoiceIds.has(transaction.invoiceId))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((transaction): PlanningBoardRow => ({
            key: transaction.id,
            label: transaction.description.trim() || "Sem descrição",
            meta: joinMeta(
                format(parseAppDate(transaction.date) ?? new Date(), "d MMM", { locale: ptBR }),
                extras.installmentsByTransactionId.has(transaction.id) ? `parcela ${extras.installmentsByTransactionId.get(transaction.id)?.done} de ${extras.installmentsByTransactionId.get(transaction.id)?.total}` : undefined,
            ),
            ring: installmentRing(extras.installmentsByTransactionId.get(transaction.id), "var(--color-violet-300)"),
            amount: transaction.value,
            active: !ignored,
            canToggle: false,
            tone: "expense",
            iconName: transaction.category.icon,
            color: "var(--color-violet-300)",
            badge: badges.get(transaction.id),
            target: { itemType: "expense", variant: "normal", item: { id: transaction.id, source: "transaction", transactionId: transaction.id, label: transaction.description, amount: transaction.value, iconName: transaction.category.icon, isDisabled: ignored } },
        }));
    const moved = invoiceTable.rows.filter((row) => row.target.itemType === "expense" && row.target.variant === "normal" && row.target.item.movedToMonthKey);

    return {
        invoiceRow,
        table: {
            ...invoiceTable,
            title: card.name,
            ignored,
            total: roundToCents(monthInvoices.reduce((sum, invoice) => sum + invoice.totalAmount + (invoice.forecastAmount ?? 0), 0)),
            count: purchases.length,
            activeCount: ignored ? 0 : purchases.length,
            rows: [...moved, ...purchases],
            caption: ignored ? "fatura fora da conta neste mês" : undefined,
        },
    };
}

function buildRows(month: MonthProjection, budgets: PlanningBoardBudget[], extras: PlanningBoardExtras): Record<PlanningTableId, PlanningBoardRow[]> {
    const counted = countedInheritedItems(month.inheritedItems, month.ignoredTables);
    const badgeByTransactionId = getBadgeByTransactionId(budgets);
    const inherited = [...month.inheritedItems, ...month.movedInvoiceItems];

    return {
        transfers: buildTransferRows(month, extras),
        income: month.incomeItems.filter((item) => item.source !== "transfer").map((item) => ({
            key: item.id,
            label: item.label,
            meta: dayMeta(item.day, "dia"),
            amount: item.amount,
            active: !item.isDisabled,
            canToggle: true,
            tone: "income",
            iconName: item.iconName,
            target: { itemType: "income", variant: "normal", item },
        })),
        expense: inherited.filter((item) => getInheritedTable(item) === "expense").map((item) => buildInheritedRow(item, badgeByTransactionId, extras)),
        invoice: inherited.filter((item) => getInheritedTable(item) === "invoice").map((item) => buildInheritedRow(item, badgeByTransactionId, extras)),
        budgets: budgets.map((budget) => {
            const spent = countedBudgetSpent(budget.spending, counted);
            return {
                key: budget.budgetId,
                label: budget.label,
                budgetUse: { spent, cap: budget.cap },
                amount: roundToCents(Math.max(0, budget.cap - spent)),
                active: budget.active,
                canToggle: true,
                tone: "expense",
                iconName: budget.iconName,
                color: budget.color ?? undefined,
                ring: { done: Math.min(spent, budget.cap), total: budget.cap, color: spent > budget.cap ? "var(--color-red-300)" : (budget.color ?? "var(--color-amber-300)") },
                badge: budget.spending.length ? { iconName: budget.iconName, color: budget.color, count: budget.spending.length, title: `${budget.spending.length} despesas` } : undefined,
                target: { itemType: "budget", budgetId: budget.budgetId },
            };
        }),
        goals: month.goalItems.map((item) => ({
            key: item.id,
            label: item.label,
            meta: joinMeta(item.kind === "expected" ? "previsto" : item.amount < 0 ? "retirado" : "guardado", extras.goalPercentById.has(item.wishItemId) ? `${extras.goalPercentById.get(item.wishItemId)}% da meta` : undefined),
            ring: extras.goalPercentById.has(item.wishItemId) ? { done: extras.goalPercentById.get(item.wishItemId) ?? 0, total: 100, color: "var(--color-pink-300)" } : undefined,
            amount: item.amount,
            active: !item.isDisabled,
            canToggle: true,
            tone: "wishlist",
            iconName: null,
            icon: Gift,
            target: { itemType: "wishlist", item },
        })),
        simulations: [
            ...month.simulatedIncomeItems.map((item): PlanningBoardRow => ({
                key: item.id,
                label: item.label,
                meta: "receita",
                amount: item.amount,
                isCredit: true,
                active: !item.isDisabled,
                canToggle: item.source === "simulated_income",
                tone: "income",
                iconName: null,
                icon: ArrowUpRight,
                target: { itemType: "income", variant: "projected", item },
            })),
            ...month.simulatedExpenseItems.map((item): PlanningBoardRow => ({
                key: item.id,
                label: item.description,
                meta: item.installmentNumber ? `parcela ${item.installmentNumber} de ${item.installmentCount}` : "só neste mês",
                ring: installmentRing(item.installmentNumber && item.installmentCount ? { done: item.installmentNumber, total: item.installmentCount } : undefined, "var(--color-accent)"),
                amount: item.amount,
                active: !item.isDisabled,
                canToggle: true,
                tone: "simulation",
                iconName: null,
                icon: ArrowDownRight,
                target: { itemType: "expense", variant: "projected", item },
            })),
        ],
    };
}

/** As tabelas do mês. */
export function buildPlanningBoard(month: MonthProjection, budgets: PlanningBoardBudget[], extras: PlanningBoardExtras): Record<PlanningTableId, PlanningBoardTable | null> {
    const rows = buildRows(month, budgets, extras);

    const toTable = (id: PlanningTableId): PlanningBoardTable | null => {
        const tableRows = rows[id];
        const activeRows = tableRows.filter((row) => row.active && !row.muted);
        // Nas simulações o total é o que sai; receitas simuladas abatem.
        const total = activeRows.reduce((sum, row) => sum + (row.isCredit ? -row.amount : row.amount), 0);

        return {
            id,
            ...TABLE_CONFIG[id],
            ignored: month.ignoredTables.has(id),
            total: roundToCents(total),
            activeCount: activeRows.length,
            count: tableRows.filter((row) => row.target.itemType !== "expense" || row.target.variant !== "normal" || !row.target.item.movedToMonthKey).length,
            rows: tableRows,
            flow: id === "transfers" ? { in: roundToCents(activeRows.reduce((sum, row) => sum + Math.max(0, row.amount), 0)), out: roundToCents(activeRows.reduce((sum, row) => sum - Math.min(0, row.amount), 0)) } : undefined,
        };
    };

    return { income: toTable("income"), expense: toTable("expense"), invoice: toTable("invoice"), budgets: toTable("budgets"), goals: toTable("goals"), simulations: toTable("simulations"), transfers: toTable("transfers") };
}
