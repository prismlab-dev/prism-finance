import { useCallback, useMemo, type Dispatch, type SetStateAction } from "react";
import { useFinanceCreditCardInvoices, useFinanceStoredTransactions, type Transaction } from "../../context/FinanceContext";
import type { CreditCardInvoice, StoredTransaction } from "../../context/finance/domainTypes";
import { isEditableInScope } from "../../context/finance/transactionSeries/installmentScope";
import { customInstallmentAmounts, NO_INSTALLMENT_OVERRIDES, spreadInstallmentDifference, type InstallmentOverrides } from "./installmentPreview";

export interface InstallmentSeriesEdit {
    /** Soma de todas as parcelas: o campo de valor mostra o gasto todo. */
    total: number;
    countInput: string;
    /** Parcelas ignoradas no início, riscadas na prévia. */
    ignoredCount: number;
    lockedIndexes: ReadonlySet<number>;
    initialOverrides: InstallmentOverrides;
    /** Mantém as travadas em qualquer mudança; "dividir igual" divide só o que sobra. */
    wrapSetOverrides: (setOverrides: Dispatch<SetStateAction<InstallmentOverrides>>, amount: number) => Dispatch<SetStateAction<InstallmentOverrides>>;
    /** Redistribui o novo total entre as parcelas não digitadas. */
    spreadTotal: (amount: number, overrides: InstallmentOverrides) => InstallmentOverrides;
    /** Valores por posição na prévia (sem as parcelas excluídas). */
    amounts: (amount: number, overrides: InstallmentOverrides) => number[];
    /** Valores por número original da parcela, que é o que a gravação lê; confere a soma. */
    installmentAmounts: (amount: number, overrides: InstallmentOverrides) => number[];
    selectedIndex: number;
}

export function buildInstallmentSeriesBase(storedTransactions: StoredTransaction[], selected: StoredTransaction, invoices: CreditCardInvoice[]) {
    const parcels = storedTransactions.filter((item) => item.groupId === selected.groupId).sort((a, b) => (a.installmentNumber ?? 1) - (b.installmentNumber ?? 1));
    const locked: InstallmentOverrides = {};
    const initialOverrides: InstallmentOverrides = {};
    // A prévia usa a posição: com uma parcela excluída, o número original deixa lacuna.
    parcels.forEach((parcel, index) => {
        const isLocked = parcel.status === "skipped" || !isEditableInScope(parcel, selected, "all", invoices);
        initialOverrides[index] = { amount: parcel.amount, manual: isLocked };
        if (isLocked) locked[index] = initialOverrides[index];
    });
    const firstOpen = parcels.findIndex((parcel) => parcel.status !== "skipped");
    return {
        locked,
        initialOverrides,
        total: parcels.reduce((cents, parcel) => cents + Math.round(parcel.amount * 100), 0) / 100,
        countInput: String(parcels.length),
        ignoredCount: firstOpen < 0 ? parcels.length : firstOpen,
        lockedIndexes: new Set(Object.keys(locked).map(Number)),
        selectedIndex: parcels.indexOf(selected),
        numbers: parcels.map((parcel) => parcel.installmentNumber ?? 1),
    };
}

/** Leva os valores por posição para o número original de cada parcela; a soma precisa bater com o total. */
export function installmentAmountsByNumber(numbers: number[], positional: number[], total: number): number[] {
    const sumCents = positional.reduce((sum, value) => sum + Math.round(value * 100), 0);
    if (positional.length !== numbers.length || sumCents !== Math.round(total * 100)) throw new Error("A soma das parcelas não confere com o total.");
    const byNumber: number[] = [];
    numbers.forEach((number, index) => { byNumber[number - 1] = positional[index]; });
    return byNumber;
}

export function useInstallmentSeriesEdit(transaction: Transaction | null, enabled: boolean): InstallmentSeriesEdit | null {
    const storedTransactions = useFinanceStoredTransactions();
    const invoices = useFinanceCreditCardInvoices();

    const base = useMemo(() => {
        const selected = enabled && transaction ? storedTransactions.find((item) => item.id === transaction.id) : undefined;
        return selected ? buildInstallmentSeriesBase(storedTransactions, selected, invoices) : null;
    }, [enabled, invoices, storedTransactions, transaction]);

    const spreadTotal = useCallback(
        (amount: number, overrides: InstallmentOverrides) => (base ? spreadInstallmentDifference(amount, base.countInput, { ...overrides, ...base.locked }) : overrides),
        [base],
    );

    const wrapSetOverrides = useCallback(
        (setOverrides: Dispatch<SetStateAction<InstallmentOverrides>>, amount: number): Dispatch<SetStateAction<InstallmentOverrides>> => (action) =>
            setOverrides((current) => {
                const next = typeof action === "function" ? action(current) : action;
                return next === NO_INSTALLMENT_OVERRIDES ? spreadTotal(amount, {}) : { ...next, ...base?.locked };
            }),
        [base, spreadTotal],
    );

    const amounts = useCallback(
        (amount: number, overrides: InstallmentOverrides) => (base ? customInstallmentAmounts(amount, Number(base.countInput), { ...overrides, ...base.locked }) ?? [] : []),
        [base],
    );

    const installmentAmounts = useCallback(
        (amount: number, overrides: InstallmentOverrides) => installmentAmountsByNumber(base?.numbers ?? [], amounts(amount, overrides), amount),
        [amounts, base],
    );

    return useMemo(() => (base ? { ...base, initialOverrides: base.initialOverrides, wrapSetOverrides, spreadTotal, amounts, installmentAmounts } : null), [amounts, base, installmentAmounts, spreadTotal, wrapSetOverrides]);
}
