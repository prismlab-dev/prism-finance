import { type CreditCard } from "../../context/FinanceContext";
import { REGISTRY_MODAL_WIDTH } from "./RegistryModal";
import { ModalStructure } from "./ModalStructure";
import { AddCreditCard } from "./AddCreditCard";

interface CreditCardModalProps {
    mode?: "create" | "edit";
    creditCardId?: string;
    initialCreditCard?: CreditCard;
}

export function CreditCardModal({ mode = "create", creditCardId, initialCreditCard }: CreditCardModalProps) {
    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <AddCreditCard mode={mode} creditCardId={creditCardId} initialCreditCard={initialCreditCard} />
        </ModalStructure>
    );
}
