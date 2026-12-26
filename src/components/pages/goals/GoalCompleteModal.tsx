import { useMemo, useState } from "react";
import type { CreditCard, Wallet } from "../../../context/FinanceContext";
import { useFinanceActions, useFinanceCategories, useFinanceCreditCards, useFinanceWallets } from "../../../context/FinanceContext";
import type { GoalPayment } from "../../../context/finance/goals/goalCompletion";
import { useFinanceFavoriteWallet } from "../../../context/finance/hooks";
import { useModal } from "../../../context/ModalContext";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { BalanceModal } from "../../modal/BalanceModal";
import { ModalStructure } from "../../modal/ModalStructure";
import { PreviewFigure, REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "../../modal/RegistryModal";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";
import { WalletOptionContent } from "../../transactions/TransactionFormParts";
import { SHEET_TRIGGER_CLASS, SheetAmount, SheetGroup, SheetRow } from "../../transactions/TransactionSheet";
import { CardLimitImpact, WalletImpact } from "../../transactions/TransactionSummaryPanel";
import { Alert } from "../../ui/Alert";
import { Button } from "../../ui/Button";
import { formatCurrency } from "../planning/planningTimelineUtils";
import { GoalPreviewItem } from "./GoalPreview";
import type { GoalView } from "./useGoalsPage";

type PaymentOption = ComboboxOptionBase & ({ wallet: Wallet; card?: undefined } | { card: CreditCard; wallet?: undefined });

export function GoalCompleteModal({ view }: { view: GoalView }) {
    const { goal, balance } = view;
    const wallets = useFinanceWallets();
    const cards = useFinanceCreditCards();
    const categories = useFinanceCategories();
    const { openModal } = useModal();
    const favoriteWalletId = useFinanceFavoriteWallet();
    const { completeGoal } = useFinanceActions();
    const { submitting, error, run } = useRegistrySubmit(() => undefined);
    const activeWallets = useMemo(() => wallets.filter((wallet) => wallet.isActive), [wallets]);
    const [amountDigits, setAmountDigits] = useState(String(Math.round(goal.value * 100)));
    // Começa pela carteira que mais guarda a meta; sem nada guardado, a favorita.
    const holder = [...view.wallets].sort((a, b) => b.balance - a.balance)[0]?.walletId;
    const initialWallet = activeWallets.find((wallet) => wallet.id === holder) ?? activeWallets.find((wallet) => wallet.id === favoriteWalletId) ?? activeWallets[0];
    const [paymentId, setPaymentId] = useState(initialWallet ? `wallet:${initialWallet.id}` : "");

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
    const categoryName = categories.find((category) => category.id === goal.categoryId)?.name ?? "Outros";

    const handleSubmit = () => {
        if (!payment || paidAmount <= 0) return;
        void run(() => completeGoal(goal.id, paidAmount, payment));
    };

    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <RegistryModal
                title={`Concluir · ${goal.description || "Sem nome"}`}
                error={error}
                submitting={submitting}
                submitLabel="Concluir meta"
                submitDisabled={!payment || paidAmount <= 0}
                onSubmit={handleSubmit}
                preview={
                    <>
                        <GoalPreviewItem goal={goal} title={goal.description || "Sem nome"} sub="vai para o histórico" value={formatCurrency(paidAmount)} />
                        <WalletImpact wallet={selectedPayment?.wallet} delta={-paidAmount} />
                        <CardLimitImpact card={selectedPayment?.card ?? null} delta={paidAmount} />
                        {selectedPayment?.card && selectedPayment.card.limit > 0 ? (
                            <div className="-mt-2.5 flex justify-between gap-2 text-[11px] text-white/40">
                                <span>em uso</span>
                                <span>limite {formatCurrency(selectedPayment.card.limit)}</span>
                            </div>
                        ) : null}
                        {balance > 0 ? <PreviewFigure label="Voltam a ficar livres" value={formatCurrency(balance)} sub="o que a meta guardava nas carteiras" /> : null}
                    </>
                }
            >
                <div className="shrink-0">
                    <SheetAmount label="Valor pago" autoFocus value={amountDigits ? formatCurrencyFromDigits(amountDigits) : ""} onChange={(value) => setAmountDigits(extractCurrencyDigits(value))} disabled={submitting} />
                </div>
                {paymentOptions.length === 0 ? (
                    <Alert tone="info">
                        Nenhuma carteira ou cartão ativo. Crie um para registrar a compra.{" "}
                        <Button variant="ghost" size="sm" onClick={() => openModal(<BalanceModal />)}>Nova carteira</Button>
                    </Alert>
                ) : null}
                <SheetGroup title="Pagamento">
                    <SheetRow label="Pago com">
                        <SingleSelectCombobox
                            hideLabel
                            label="Forma de pagamento"
                            value={paymentId}
                            placeholder="Carteira ou cartão"
                            emptyMessage="Nenhuma carteira ou cartão."
                            options={paymentOptions}
                            onChange={setPaymentId}
                            triggerClassName={SHEET_TRIGGER_CLASS}
                            disabled={submitting}
                            renderOptionContent={(option) => (option.wallet ? <WalletOptionContent option={{ label: option.label, wallet: option.wallet }} /> : <span className="truncate">{option.label}</span>)}
                        />
                    </SheetRow>
                    {payment ? (
                        <SheetRow label="Lançamento" meta={payment.kind === "creditCard" ? "pendente" : undefined}>
                            <span className="flex min-h-12 items-center text-sm text-white/55">{payment.kind === "creditCard" ? "Compra no cartão, hoje" : `Despesa em ${categoryName}, hoje`}</span>
                        </SheetRow>
                    ) : null}
                </SheetGroup>
            </RegistryModal>
        </ModalStructure>
    );
}
