import type { TransactionType } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { TransactionForm, type TransactionFormPrefill } from "../transactions/TransactionForm";
import type { TransactionSheetKind } from "../transactions/TransactionSheet";
import { AddCardSpending } from "./AddCardSpending";
import { ModalStructure } from "./ModalStructure";

interface AddTransactionModalProps {
    type: Extract<TransactionType, "income" | "spending">;
    prefill?: TransactionFormPrefill;
    /** Roda depois que a transação foi salva, antes de fechar. */
    onSaved?: () => Promise<void>;
}

/** Abre o modal de criação do tipo escolhido no seletor do topo. */
export function useOpenTransactionKind() {
    const { openModal } = useModal();
    return (kind: TransactionSheetKind) => openModal(kind === "card" ? <AddCardSpending /> : <AddTransactionModal type={kind} />);
}

export function AddTransactionModal({ type, prefill, onSaved }: AddTransactionModalProps) {
    const openKind = useOpenTransactionKind();
    // Fluxos com dados pré-preenchidos (equipe, sugestões) ficam presos ao tipo pedido.
    const canSwitch = !prefill && !onSaved;

    return (
        <ModalStructure height="auto" width="1040px">
            <TransactionForm type={type} prefill={prefill} onSaved={onSaved} onTypeChange={canSwitch ? openKind : undefined} />
        </ModalStructure>
    );
}
