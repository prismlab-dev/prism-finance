import { useMemo } from "react";
import { useFinanceCreditCards, useFinanceFavoriteWallet, useFinanceWallets, type Category, type CreditCard, type Wallet } from "../../../context/FinanceContext";
import { DEFAULT_EXPENSE_CATEGORY_ID, DEFAULT_INCOME_CATEGORY_ID } from "../../../context/finance/constants";
import type { ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";

export interface PaymentOption extends ComboboxOptionBase {
    source: Wallet | CreditCard;
    isCard: boolean;
}

export interface TeamCategoryOption extends ComboboxOptionBase {
    category: Category;
    level: 0 | 1;
    /** "Raiz › Sub", como o campo mostra a escolha. */
    path: string;
}

interface UseTeamExpenseOptions {
    categories: Category[];
    kind: "expense" | "income";
    paymentChoice: string;
    categoryChoice: string;
}

/** Carteiras/cartões e categorias da equipe, já com o padrão marcado quando o usuário não escolheu. */
export function useTeamExpenseOptions({ categories, kind, paymentChoice, categoryChoice }: UseTeamExpenseOptions) {
    const wallets = useFinanceWallets();
    const creditCards = useFinanceCreditCards();
    const favoriteWalletId = useFinanceFavoriteWallet();
    const paymentOptions = useMemo<PaymentOption[]>(() => [
        ...wallets.filter((wallet) => wallet.isActive).map((wallet) => ({ id: `wallet:${wallet.id}`, label: wallet.name, searchText: wallet.name, source: wallet, isCard: false })),
        // Receita entra numa carteira; cartão só para despesa.
        ...(kind === "income" ? [] : creditCards.filter((card) => card.isActive).map((card) => ({ id: `card:${card.id}`, label: card.name, searchText: `${card.name} cartão`, source: card, isCard: true }))),
    ], [creditCards, kind, wallets]);
    const categoryOptions = useMemo<TeamCategoryOption[]>(() => {
        const ofKind = categories.filter((category) => category.type === kind && category.isActive);
        return ofKind.filter((category) => !category.parentId).flatMap((root) => [
            { id: root.id, label: root.name, searchText: root.name, category: root, level: 0 as const, path: root.name },
            ...ofKind.filter((category) => category.parentId === root.id)
                .map((sub) => ({ id: sub.id, label: sub.name, searchText: `${sub.name} ${root.name}`, category: sub, level: 1 as const, path: `${root.name} › ${sub.name}` })),
        ]);
    }, [categories, kind]);
    // Sem escolha do usuário, já vem marcada a carteira favorita e o "Sem categoria" da equipe.
    const paymentId = paymentChoice || (paymentOptions.find((option) => option.id === `wallet:${favoriteWalletId}`) ?? paymentOptions[0])?.id || "";
    const categoryId = categoryChoice || (categoryOptions.find((option) => option.id === (kind === "income" ? DEFAULT_INCOME_CATEGORY_ID : DEFAULT_EXPENSE_CATEGORY_ID)) ?? categoryOptions[0])?.id || "";
    const targetId = paymentId.slice(paymentId.indexOf(":") + 1);

    return {
        paymentOptions,
        categoryOptions,
        paymentId,
        categoryId,
        targetId,
        card: paymentId.startsWith("card:") ? creditCards.find((card) => card.id === targetId) : undefined,
        wallet: paymentId.startsWith("wallet:") ? wallets.find((wallet) => wallet.id === targetId) : undefined,
    };
}
