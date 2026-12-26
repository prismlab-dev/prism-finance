import { CardSpendingForm, type CardSpendingFormPrefill } from "../transactions/CardSpendingForm";
import { useOpenTransactionKind } from "./AddTransaction";
import { ModalStructure } from "./ModalStructure";

interface AddCardSpendingProps {
    prefill?: CardSpendingFormPrefill;
}

export function AddCardSpending({ prefill }: AddCardSpendingProps) {
    const openKind = useOpenTransactionKind();

    return (
        <ModalStructure height="auto" width="1040px">
            <CardSpendingForm prefill={prefill} onTypeChange={prefill ? undefined : openKind} />
        </ModalStructure>
    );
}
