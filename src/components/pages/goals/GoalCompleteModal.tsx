import { CircleDollarSign } from "lucide-react";
import { useMemo, useState } from "react";
import type { CreditCard, Wallet } from "../../../context/FinanceContext";
import { useFinanceActions, useFinanceCreditCards, useFinanceWallets } from "../../../context/FinanceContext";
import type { GoalPayment } from "../../../context/finance/goals/goalCompletion";
import { useFinanceFavoriteWallet } from "../../../context/finance/hooks";
import { useModal } from "../../../context/ModalContext";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { ModalBody, ModalCancelButton, ModalError, ModalFooter, ModalHeader, ModalPanel, ModalPrimaryButton } from "../../modal/ModalChrome";
import { ModalStructure } from "../../modal/ModalStructure";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";
import { TransactionFieldIcon } from "../../transactions/TransactionFieldIcon";
import { WalletOptionContent } from "../../transactions/TransactionFormParts";
import { FIELD_EMBEDDED_INPUT_CLASS, FIELD_ICON_CONTROL_CLASS } from "../../transactions/transactionForm.constants";
import { formatCurrency } from "../planning/planningTimelineUtils";
import type { GoalView } from "./useGoalsPage";

type PaymentOption = ComboboxOptionBase & ({ wallet: Wallet; card?: undefined } | { card: CreditCard; wallet?: undefined });

export function GoalCompleteModal({ view }: { view: GoalView }) {
    const { goal, balance } = view;
    const wallets = useFinanceWallets();
    const cards = useFinanceCreditCards();
    const favoriteWalletId = useFinanceFavoriteWallet();
    const { completeGoal } = useFinanceActions();
    const { closeModal } = useModal();
    const activeWallets = useMemo(() => wallets.filter((wallet) => wallet.isActive), [wallets]);
    const [amountDigits, setAmountDigits] = useState(String(Math.round(goal.value * 100)));
    // Começa pela carteira que mais guarda a meta; sem nada guardado, a favorita.
    const holder = [...view.wallets].sort((a, b) => b.balance - a.balance)[0]?.walletId;
    const initialWallet = activeWallets.find((wallet) => wallet.id === holder) ?? activeWallets.find((wallet) => wallet.id === favoriteWalletId) ?? activeWallets[0];
    const [paymentId, setPaymentId] = useState(initialWallet ? `wallet:${initialWallet.id}` : "");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const paymentOptions = useMemo<PaymentOption[]>(
        () => [
            ...activeWallets.map((wallet) => ({ id: `wallet:${wallet.id}`, label: wallet.name, searchText: wallet.name, wallet })),
            ...cards.filter((card) => card.isActive).map((card) => ({ id: `card:${card.id}`, label: `Cartão ${card.name}`, searchText: card.name, card })),
        ],
        [activeWallets, cards],
    );
    const selectedPayment = paymentOptions.find((option) => option.id === paymentId);
    const paidAmount = parseCurrencyDigitsToNumber(amountDigits);
    const payment: GoalPayment | null = selectedPayment?.wallet
        ? { kind: "wallet", walletId: selectedPayment.wallet.id }
        : selectedPayment?.card
          ? { kind: "creditCard", creditCardId: selectedPayment.card.id }
          : null;

    const handleSubmit = async () => {
        if (!payment || paidAmount <= 0 || submitting) return;
        setSubmitting(true);
        setError(null);
        try {
            await completeGoal(goal.id, paidAmount, payment);
            closeModal();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível concluir a meta.");
            setSubmitting(false);
        }
    };

    return (
        <ModalStructure height="auto" width="520px">
            <ModalPanel>
                <ModalHeader title={`Concluir "${goal.description}"`} disabled={submitting} />
                <ModalBody className="flex flex-col gap-2">
                    <p className="text-sm text-white/55">
                        Registra a compra e move a meta para o histórico. {balance > 0 ? `Os ${formatCurrency(balance)} guardados voltam a ficar livres nas carteiras.` : null}
                    </p>
                    <label className={`${FIELD_ICON_CONTROL_CLASS} flex min-h-[50px] items-center gap-2`}>
                        <TransactionFieldIcon icon={CircleDollarSign} />
                        <input
                            aria-label="Valor pago"
                            type="text"
                            inputMode="numeric"
                            value={formatCurrencyFromDigits(amountDigits)}
                            onChange={(event) => setAmountDigits(extractCurrencyDigits(event.target.value))}
                            className={`${FIELD_EMBEDDED_INPUT_CLASS} tabular-nums`}
                            placeholder="R$ 0,00"
                        />
                    </label>
                    <SingleSelectCombobox
                        label="Forma de pagamento"
                        value={paymentId}
                        placeholder="Selecione a carteira ou o cartão"
                        emptyMessage="Nenhuma carteira ou cartão."
                        options={paymentOptions}
                        onChange={setPaymentId}
                        renderOptionContent={(option) => (option.wallet ? <WalletOptionContent option={{ label: option.label, wallet: option.wallet }} /> : <span className="truncate">{option.label}</span>)}
                    />
                    {error ? <ModalError>{error}</ModalError> : null}
                </ModalBody>
                <ModalFooter>
                    <ModalCancelButton disabled={submitting} />
                    <ModalPrimaryButton onClick={() => void handleSubmit()} disabled={!payment || paidAmount <= 0 || submitting}>
                        {submitting ? "Concluindo..." : "Concluir meta"}
                    </ModalPrimaryButton>
                </ModalFooter>
            </ModalPanel>
        </ModalStructure>
    );
}
