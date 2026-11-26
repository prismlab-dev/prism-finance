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
interface WalletOption extends ComboboxOptionBase {
    wallet: Wallet;
}

export function GoalCompleteModal({ view }: { view: GoalView }) {
    const { goal, balance } = view;
    const wallets = useFinanceWallets();
    const cards = useFinanceCreditCards();
    const favoriteWalletId = useFinanceFavoriteWallet();
    const { completeGoal } = useFinanceActions();
    const { closeModal } = useModal();
    const activeWallets = useMemo(() => wallets.filter((wallet) => wallet.isActive), [wallets]);
    const [amountDigits, setAmountDigits] = useState(String(Math.round(goal.value * 100)));
    const [paymentId, setPaymentId] = useState(goal.walletId ? `wallet:${goal.walletId}` : activeWallets[0] ? `wallet:${activeWallets[0].id}` : "");
    // A devolução sai da carteira da meta, então ela não pode ser o destino.
    const refundWallets = useMemo(() => activeWallets.filter((wallet) => wallet.id !== goal.walletId), [activeWallets, goal.walletId]);
    const [refundWalletId, setRefundWalletId] = useState(refundWallets.find((wallet) => wallet.id === favoriteWalletId)?.id ?? refundWallets[0]?.id ?? "");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const paymentOptions = useMemo<PaymentOption[]>(
        () => [
            ...activeWallets.map((wallet) => ({ id: `wallet:${wallet.id}`, label: wallet.name, searchText: wallet.name, wallet })),
            ...cards.filter((card) => card.isActive).map((card) => ({ id: `card:${card.id}`, label: `Cartão ${card.name}`, searchText: card.name, card })),
        ],
        [activeWallets, cards],
    );
    const walletOptions = useMemo<WalletOption[]>(() => refundWallets.map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet })), [refundWallets]);
    const selectedPayment = paymentOptions.find((option) => option.id === paymentId);
    const paidAmount = parseCurrencyDigitsToNumber(amountDigits);
    const payment: GoalPayment | null = selectedPayment?.wallet
        ? { kind: "wallet", walletId: selectedPayment.wallet.id }
        : selectedPayment?.card && (refundWalletId || goal.walletId)
          ? { kind: "creditCard", creditCardId: selectedPayment.card.id, refundWalletId: refundWalletId || goal.walletId || "" }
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
                        Registra a compra e move a meta para o histórico. {goal.walletId ? `Guardado: ${formatCurrency(balance)}.` : null}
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
                    {selectedPayment?.card ? (
                        <SingleSelectCombobox
                            label="Devolver o guardado para"
                            value={refundWalletId}
                            placeholder="Selecione a carteira"
                            emptyMessage="Nenhuma carteira encontrada."
                            options={walletOptions}
                            onChange={setRefundWalletId}
                            renderOptionContent={(option) => <WalletOptionContent option={option} />}
                        />
                    ) : null}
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
