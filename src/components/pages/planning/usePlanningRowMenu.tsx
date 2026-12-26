import { useEffect, useMemo, useState, type MouseEvent } from "react";
import type { PlanningBoardRow, PlanningRowTarget } from "./planningBoard";
import { PlanningProjectionContextMenu, type PlanningProjectionContextMenuState } from "./PlanningProjectionContextMenu";
import { buildPlanningProjectionContextActions, type PlanningProjectionContextAction } from "./planningProjectionContextActions";
import type { InheritedExpenseItem, SimulatedExpenseItem, SimulatedIncomeItem } from "./planningTimelineTypes";

export interface PlanningRowMenuHandlers {
    onToggle: (target: PlanningRowTarget) => void;
    onDeleteExpense: (expenseId: string) => void;
    onDeleteIncome: (income: SimulatedIncomeItem) => void;
    onEditExpense: (expense: SimulatedExpenseItem) => void;
    onEditIncome: (income: SimulatedIncomeItem) => void;
    onEditWishlistItem: (wishItemId: string) => void;
    onOpenTransaction: (transactionId: string) => void;
    onOpenInvoice: (invoiceId: string) => void;
    onMoveInvoice: (item: InheritedExpenseItem) => void;
    onRestoreInvoiceMonth: (invoiceId: string) => void;
}

type MenuState = PlanningProjectionContextMenuState & { row: PlanningBoardRow };

function buildActions({ target, active, canToggle }: PlanningBoardRow, monthKey: string | null): PlanningProjectionContextAction[] {
    if (target.itemType === "budget") return [];

    const isNormal = target.itemType !== "wishlist" && target.variant === "normal";
    const invoiceItem = target.itemType === "expense" && target.variant === "normal" && target.item.source === "invoice" ? target.item : null;
    const isGhostInvoice = Boolean(invoiceItem?.movedToMonthKey);
    const isTransfer = isNormal && target.item.source === "transfer";

    return buildPlanningProjectionContextActions({
        itemType: target.itemType,
        isActive: active,
        canToggle: canToggle && !isGhostInvoice && !(target.itemType === "income" && target.variant === "projected" && target.item.source !== "simulated_income"),
        canRemove: !isNormal && target.itemType !== "wishlist",
        canMove: Boolean(invoiceItem),
        canRestore: isGhostInvoice || (invoiceItem?.dueMonthKey !== undefined && invoiceItem.dueMonthKey !== monthKey),
        editLabel: isNormal ? (invoiceItem ? "Abrir fatura" : isTransfer ? "Abrir transferência" : target.itemType === "income" ? "Abrir receita" : "Abrir despesa") : undefined,
    });
}

/** Menu de contexto das linhas: abrir, editar, remover, mover fatura. */
export function usePlanningRowMenu(monthKey: string | null, handlers: PlanningRowMenuHandlers) {
    const [state, setState] = useState<MenuState | null>(null);
    const actions = useMemo(() => (state ? buildActions(state.row, monthKey) : []), [monthKey, state]);

    useEffect(() => {
        setState(null);
    }, [monthKey]);

    const openMenu = (event: MouseEvent, row: PlanningBoardRow) => {
        // Orçamento e ajuste legado de receita não têm ações.
        if (row.target.itemType === "budget" || (row.target.itemType === "income" && row.target.variant === "projected" && row.target.item.source !== "simulated_income")) return;
        event.preventDefault();
        setState({ itemId: row.key, row, x: event.clientX, y: event.clientY });
    };

    const handleSelect = (action: PlanningProjectionContextAction) => {
        if (!state) return;
        const { target } = state.row;
        setState(null);

        if (action.id === "toggle") {
            handlers.onToggle(target);
        } else if (target.itemType === "income") {
            if (target.variant === "normal") {
                if (action.id === "edit" && target.item.transactionId) handlers.onOpenTransaction(target.item.transactionId);
            } else if (action.id === "edit") {
                handlers.onEditIncome(target.item);
            } else if (action.id === "remove") {
                handlers.onDeleteIncome(target.item);
            }
        } else if (target.itemType === "expense") {
            if (target.variant === "projected") {
                if (action.id === "edit") handlers.onEditExpense(target.item);
                if (action.id === "remove") handlers.onDeleteExpense(target.item.id);
            } else if (action.id === "edit") {
                if (target.item.source === "invoice" && target.item.invoiceId) handlers.onOpenInvoice(target.item.invoiceId);
                else if (target.item.transactionId) handlers.onOpenTransaction(target.item.transactionId);
            } else if (action.id === "move") {
                handlers.onMoveInvoice(target.item);
            } else if (action.id === "restore" && target.item.invoiceId) {
                handlers.onRestoreInvoiceMonth(target.item.invoiceId);
            }
        } else if (target.itemType === "wishlist" && action.id === "edit") {
            handlers.onEditWishlistItem(target.item.wishItemId);
        }
    };

    const menu = <PlanningProjectionContextMenu state={state} actions={actions} onSelect={handleSelect} onClose={() => setState(null)} />;

    return { openMenu, menu };
}
