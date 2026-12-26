import { useMemo, useState } from "react";
import { useFinance } from "../../../../context/FinanceContext";
import { suggestPluggyTarget, type PluggyAccount } from "../../../../lib/pluggyImport";

interface SavedChoice {
    targetId?: string;
    /** Data da última importação, usada como início da próxima. */
    importedOn?: string;
}

function read(key: string): Record<string, SavedChoice> {
    try {
        return JSON.parse(localStorage.getItem(key) ?? "{}");
    } catch {
        return {};
    }
}

/** Destino de cada conta do banco: o escolhido antes ou, se não houver, o sugerido pelo nome. */
export function usePluggyTargets() {
    const { user, wallets, creditCards } = useFinance();
    const key = `prism:pluggy:${user?.uid ?? ""}`;
    const [saved, setSaved] = useState(() => read(key));
    const activeWallets = useMemo(() => wallets.filter((wallet) => wallet.isActive), [wallets]);
    const activeCards = useMemo(() => creditCards.filter((card) => card.isActive), [creditCards]);

    const targetsOf = (account: PluggyAccount) => (account.type === "CREDIT" ? activeCards : activeWallets);
    const targetIdOf = (account: PluggyAccount) => {
        const chosen = saved[account.id]?.targetId;
        if (targetsOf(account).some((target) => target.id === chosen)) return chosen!;
        const byName = suggestPluggyTarget(account, targetsOf(account));
        if (byName || account.type !== "CREDIT") return byName;
        // Sem nome parecido no cartão: o único ligado à carteira daquele banco.
        const walletId = suggestPluggyTarget(account, activeWallets);
        const linked = activeCards.filter((card) => walletId && card.bankWalletId === walletId);
        return linked.length === 1 ? linked[0].id : "";
    };
    const remember = (accountId: string, choice: SavedChoice) => {
        const current = read(key);
        const next = { ...current, [accountId]: { ...current[accountId], ...choice } };
        setSaved(next);
        try {
            localStorage.setItem(key, JSON.stringify(next));
        } catch {
            // Sem armazenamento, a escolha vale só enquanto a tela estiver aberta.
        }
    };

    return { targetsOf, targetIdOf, importedOn: (accountId: string) => saved[accountId]?.importedOn, remember };
}
