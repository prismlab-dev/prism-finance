import { useMemo, useState } from "react";
import type { Wallet } from "../../../context/FinanceContext";
import { useFinanceActions, useFinanceGoalBalances, useFinanceWallets } from "../../../context/FinanceContext";
import { createId, getTodayDate } from "../../../context/finance/helpers";
import { useFinanceFavoriteWallet } from "../../../context/finance/hooks";
import { monthlyNeeded } from "../../../context/finance/goals/goalPlanning";
import { useModal } from "../../../context/ModalContext";
import { parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { BalanceModal } from "../../modal/BalanceModal";
import { ModalStructure } from "../../modal/ModalStructure";
import { REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "../../modal/RegistryModal";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";
import { WalletOptionContent } from "../../transactions/TransactionFormParts";
import { SHEET_TRIGGER_CLASS, SheetGroup, SheetRow } from "../../transactions/TransactionSheet";
import { formatCurrency, getCurrentMonthKey } from "../planning/planningTimelineUtils";
import { GoalAmountField } from "./GoalAmountField";
import { GoalEmptyState } from "./GoalEmptyState";
import { GoalHeldWallets } from "./GoalHeldWallets";
import { GoalMoneySummary } from "./GoalMoneySummary";
import { amountShortcuts } from "./goalShortcuts";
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
    const { openModal } = useModal();
    const { submitting, error, run } = useRegistrySubmit(() => undefined);
    const wallets = useFinanceWallets();
    const balances = useFinanceGoalBalances();
    const favoriteWalletId = useFinanceFavoriteWallet();

    // Livre = saldo menos o que todas as metas reservam na carteira.
    const freeByWallet = useMemo(() => {
        const reservedByWallet = new Map<string, number>();
        for (const balance of balances.values()) {
            for (const item of balance.wallets) reservedByWallet.set(item.walletId, (reservedByWallet.get(item.walletId) ?? 0) + Math.max(0, item.reserved));
        }
        return new Map(wallets.map((wallet) => [wallet.id, Math.round((wallet.balance - (reservedByWallet.get(wallet.id) ?? 0)) * 100) / 100]));
    }, [balances, wallets]);
    const walletOptions = useMemo<WalletOption[]>(
        () => wallets.filter((wallet) => wallet.isActive).map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet, free: freeByWallet.get(wallet.id) ?? 0 })),
        [freeByWallet, wallets],
    );
    const held = useMemo(() => view.wallets.filter((item) => item.reserved > 0), [view.wallets]);

    const initialWalletId = isSave
        ? (walletOptions.find((option) => option.id === favoriteWalletId) ?? [...walletOptions].sort((a, b) => b.free - a.free)[0])?.id ?? ""
        : held[0]?.walletId ?? "";
    const [walletId, setWalletId] = useState(initialWalletId);
    const heldHere = held.find((item) => item.walletId === walletId);
    const limit = isSave ? walletOptions.find((option) => option.id === walletId)?.free ?? 0 : heldHere?.reserved ?? 0;
    const [amountDigits, setAmountDigits] = useState(isSave ? "" : String(Math.round(limit * 100)));
    const amount = parseCurrencyDigitsToNumber(amountDigits);
    const movementAmount = goalMovementAmount(amount, direction, limit);
    const walletName = (id: string) => wallets.find((wallet) => wallet.id === id)?.name ?? "Carteira excluída";
    const hasSource = isSave ? walletOptions.length > 0 : held.length > 0;

    const overLimit = amount > 0 && movementAmount === null;
    const shortcuts = amountShortcuts({ direction, amount, limit, monthly: monthlyNeeded(goal, view.balance, getCurrentMonthKey()) });

    const chooseHeld = (id: string) => {
        setWalletId(id);
        setAmountDigits(String(Math.round((held.find((item) => item.walletId === id)?.reserved ?? 0) * 100)));
    };

    const submit = () => {
        if (movementAmount === null || !walletId) return;
        void run(() => addWishItem({ ...goal, movements: [...goal.movements, { id: createId("gm"), walletId, amount: movementAmount, date: getTodayDate(), note: null }] }));
    };

    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <RegistryModal
                title={`${isSave ? "Adicionar" : "Tirar"} · ${goal.description || "Sem nome"}`}
                error={error}
                submitting={submitting}
                submitLabel={`${isSave ? "Adicionar" : "Devolver"} ${formatCurrency(amount)}`}
                submitDisabled={movementAmount === null || !walletId}
                onSubmit={submit}
                preview={<GoalMoneySummary view={view} delta={movementAmount ?? 0} walletName={walletId ? walletName(walletId) : null} free={freeByWallet.get(walletId) ?? 0} />}
            >
                {hasSource ? (
                    <>
                        <GoalAmountField
                            autoFocus={isSave}
                            digits={amountDigits}
                            onChange={setAmountDigits}
                            shortcuts={shortcuts}
                            error={overLimit ? (isSave ? `Livre em ${walletName(walletId)}: ${formatCurrency(Math.max(0, limit))}.` : `A meta tem ${formatCurrency(limit)} em ${walletName(walletId)}.`) : null}
                            disabled={submitting}
                        />
                        {isSave ? (
                            <SheetGroup title="De onde sai">
                                <SheetRow label="Carteira" meta={walletId ? `livre ${formatCurrency(freeByWallet.get(walletId) ?? 0)}` : undefined}>
                                    <SingleSelectCombobox
                                        hideLabel
                                        label="Carteira"
                                        value={walletId}
                                        placeholder="De qual carteira"
                                        emptyMessage="Nenhuma carteira ativa."
                                        options={walletOptions}
                                        onChange={setWalletId}
                                        triggerClassName={SHEET_TRIGGER_CLASS}
                                        renderSelectedContent={(option) => <WalletOptionContent option={option} />}
                                        disabled={submitting}
                                        renderOptionContent={(option) => (
                                            <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                                                <WalletOptionContent option={option} />
                                                <span className="shrink-0 text-xs tabular-nums text-white/45">Livre {formatCurrency(option.free)}</span>
                                            </span>
                                        )}
                                    />
                                </SheetRow>
                            </SheetGroup>
                        ) : (
                            <SheetGroup title="Onde está o dinheiro da meta">
                                <GoalHeldWallets held={held} value={walletId} onChange={chooseHeld} disabled={submitting} />
                            </SheetGroup>
                        )}
                    </>
                ) : (
                    <GoalEmptyState
                        title={isSave ? "Nenhuma carteira ativa" : "Nada guardado ainda"}
                        description={isSave ? "Crie uma carteira para guardar dinheiro nesta meta." : "Esta meta não tem dinheiro em nenhuma carteira."}
                        actionLabel={isSave ? "Nova carteira" : "Adicionar à meta"}
                        onAction={() => openModal(isSave ? <BalanceModal /> : <GoalMoneyModal view={view} direction="save" />)}
                    />
                )}
            </RegistryModal>
        </ModalStructure>
    );
}
