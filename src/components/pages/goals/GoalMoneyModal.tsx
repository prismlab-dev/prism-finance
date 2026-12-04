import { CircleDollarSign } from "lucide-react";
import { useMemo, useState } from "react";
import type { Wallet } from "../../../context/FinanceContext";
import { useFinanceActions, useFinanceGoalBalances, useFinanceWallets } from "../../../context/FinanceContext";
import { createId, getTodayDate } from "../../../context/finance/helpers";
import { useFinanceFavoriteWallet } from "../../../context/finance/hooks";
import { useModal } from "../../../context/ModalContext";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { WalletAvatar } from "../../common/WalletAvatar";
import { ModalBody, ModalCancelButton, ModalError, ModalFooter, ModalHeader, ModalPanel, ModalPrimaryButton } from "../../modal/ModalChrome";
import { ModalStructure } from "../../modal/ModalStructure";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";
import { TransactionFieldIcon } from "../../transactions/TransactionFieldIcon";
import { WalletOptionContent } from "../../transactions/TransactionFormParts";
import { FIELD_EMBEDDED_INPUT_CLASS, FIELD_ICON_CONTROL_CLASS } from "../../transactions/transactionForm.constants";
import { formatCurrency } from "../planning/planningTimelineUtils";
import type { GoalView } from "./useGoalsPage";

type Direction = "save" | "withdraw";

interface WalletOption extends ComboboxOptionBase {
    wallet: Wallet;
    free: number;
}

interface GoalMoneyModalProps {
    view: GoalView;
    direction: Direction;
}

/** Valor do movimento ou null quando não cabe: adicionar até o livre da carteira, devolver até o reservado nela. */
export function goalMovementAmount(amount: number, direction: Direction, limit: number): number | null {
    if (!(amount > 0) || amount > limit + 0.001) return null;
    return Math.round((direction === "save" ? amount : -amount) * 100) / 100;
}

/**
 * Adicionar à meta reserva parte do saldo livre de uma carteira; devolver libera o que a
 * meta guarda numa carteira. Nenhum dinheiro sai da carteira: o banco confere os limites.
 */
export function GoalMoneyModal({ view, direction }: GoalMoneyModalProps) {
    const { goal } = view;
    const isSave = direction === "save";
    const { addWishItem } = useFinanceActions();
    const { closeModal } = useModal();
    const wallets = useFinanceWallets();
    const balances = useFinanceGoalBalances();
    const favoriteWalletId = useFinanceFavoriteWallet();

    // Livre = saldo menos o que todas as metas reservam na carteira.
    const walletOptions = useMemo<WalletOption[]>(() => {
        const reservedByWallet = new Map<string, number>();
        for (const balance of balances.values()) {
            for (const item of balance.wallets) reservedByWallet.set(item.walletId, (reservedByWallet.get(item.walletId) ?? 0) + Math.max(0, item.reserved));
        }
        return wallets
            .filter((wallet) => wallet.isActive)
            .map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet, free: Math.round((wallet.balance - (reservedByWallet.get(wallet.id) ?? 0)) * 100) / 100 }));
    }, [balances, wallets]);
    const held = useMemo(() => view.wallets.filter((item) => item.reserved > 0), [view.wallets]);

    const initialWalletId = isSave
        ? (walletOptions.find((option) => option.id === favoriteWalletId) ?? [...walletOptions].sort((a, b) => b.free - a.free)[0])?.id ?? ""
        : held[0]?.walletId ?? "";
    const [walletId, setWalletId] = useState(initialWalletId);
    const heldHere = held.find((item) => item.walletId === walletId);
    const limit = isSave ? walletOptions.find((option) => option.id === walletId)?.free ?? 0 : heldHere?.reserved ?? 0;
    const [amountDigits, setAmountDigits] = useState(isSave ? "" : String(Math.round(limit * 100)));
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const amount = parseCurrencyDigitsToNumber(amountDigits);
    const movementAmount = goalMovementAmount(amount, direction, limit);
    const walletName = (id: string) => wallets.find((wallet) => wallet.id === id)?.name ?? "Carteira excluída";

    const chooseHeld = (id: string) => {
        setWalletId(id);
        setAmountDigits(String(Math.round((held.find((item) => item.walletId === id)?.reserved ?? 0) * 100)));
    };

    const submit = async () => {
        if (movementAmount === null || !walletId || submitting) return;
        setSubmitting(true);
        setError(null);
        try {
            await addWishItem({ ...goal, movements: [...goal.movements, { id: createId("gm"), walletId, amount: movementAmount, date: getTodayDate(), note: null }] });
            closeModal();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível salvar. Tente novamente.");
            setSubmitting(false);
        }
    };

    return (
        <ModalStructure height="auto" width="480px">
            <ModalPanel>
                <ModalHeader title={isSave ? "Adicionar à meta" : "Tirar da meta"} disabled={submitting} />
                <ModalBody className="flex flex-col gap-3">
                    {isSave ? (
                        <>
                            <SingleSelectCombobox
                                label="Carteira"
                                value={walletId}
                                placeholder="De qual carteira"
                                emptyMessage="Nenhuma carteira ativa."
                                options={walletOptions}
                                onChange={setWalletId}
                                renderOptionContent={(option) => (
                                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                                        <WalletOptionContent option={option} />
                                        <span className="shrink-0 text-xs tabular-nums text-white/45">Livre {formatCurrency(option.free)}</span>
                                    </span>
                                )}
                            />
                            <p className="ml-1 text-xs text-white/45">O dinheiro continua na carteira; só deixa de contar como livre.</p>
                        </>
                    ) : held.length === 0 ? (
                        <p className="text-sm text-white/55">Esta meta não tem dinheiro guardado em nenhuma carteira.</p>
                    ) : (
                        <div role="radiogroup" aria-label="Onde está o dinheiro da meta" className="flex flex-col gap-1.5">
                            <p className="ml-1 text-xs text-white/45">Onde está o dinheiro da meta</p>
                            {held.map((item) => {
                                const wallet = wallets.find((entry) => entry.id === item.walletId);
                                const selected = item.walletId === walletId;
                                return (
                                    <button
                                        key={item.walletId}
                                        type="button"
                                        role="radio"
                                        aria-checked={selected}
                                        onClick={() => chooseHeld(item.walletId)}
                                        className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                                            selected ? "border-white/25 bg-white/[0.06]" : "border-white/[0.08] hover:bg-white/[0.03]"
                                        }`}
                                    >
                                        {wallet ? <WalletAvatar wallet={wallet} className="h-7 w-7 rounded-lg" iconSize={14} /> : null}
                                        <span className="min-w-0 flex-1 truncate text-white">{walletName(item.walletId)}</span>
                                        <span className="shrink-0 text-right tabular-nums">
                                            <span className="block text-white">{formatCurrency(item.balance)}</span>
                                            {item.deducted > 0 ? <span className="block text-xs text-amber-200/80">{formatCurrency(item.deducted)} descontado</span> : null}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {isSave || held.length > 0 ? (
                        <label className={`${FIELD_ICON_CONTROL_CLASS} flex min-h-[50px] items-center gap-2`}>
                            <TransactionFieldIcon icon={CircleDollarSign} />
                            <input
                                autoFocus={isSave}
                                aria-label="Valor"
                                type="text"
                                inputMode="numeric"
                                value={formatCurrencyFromDigits(amountDigits)}
                                onChange={(event) => setAmountDigits(extractCurrencyDigits(event.target.value))}
                                className={`${FIELD_EMBEDDED_INPUT_CLASS} tabular-nums`}
                                placeholder="R$ 0,00"
                            />
                        </label>
                    ) : null}
                    {amount > 0 && movementAmount === null ? (
                        <p role="alert" className="ml-1 text-xs text-rose-300">
                            {isSave ? `Livre em ${walletName(walletId)}: ${formatCurrency(Math.max(0, limit))}.` : `A meta tem ${formatCurrency(limit)} em ${walletName(walletId)}.`}
                        </p>
                    ) : null}
                    {error ? <ModalError>{error}</ModalError> : null}
                </ModalBody>
                <ModalFooter>
                    <ModalCancelButton disabled={submitting} />
                    <ModalPrimaryButton onClick={() => void submit()} disabled={movementAmount === null || submitting}>
                        {submitting ? "Salvando..." : isSave ? `Adicionar ${formatCurrency(amount)}` : `Devolver ${formatCurrency(amount)}`}
                    </ModalPrimaryButton>
                </ModalFooter>
            </ModalPanel>
        </ModalStructure>
    );
}
