import { useMemo } from "react";
import { useFinanceSession, type Wallet } from "../../context/FinanceContext";
import { useTeam } from "../../context/team/TeamContext";
import { isOutsideEndpoint, TEAM_ENDPOINT, teamMemberEndpoint } from "./teamTransfer";
import { formatCurrencyBRL } from "./transactionView";
import { NO_WALLET_OPTION, toWalletEndpoint, type WalletEndpointOption } from "./WalletEndpoint";

const OUTSIDE: EndpointOption = { ...NO_WALLET_OPTION, meta: "" };

/** `meta` é o texto à direita: saldo da carteira, "equipe" ou "membro". */
export interface EndpointOption extends WalletEndpointOption {
    meta: string;
    /** Equipe ou membro. */
    person?: { name: string; avatarImage: string | null; isTeam: boolean };
}

interface TransferEndpointsInput {
    wallets: Wallet[];
    sourceId: string;
    isEditing: boolean;
}

/** Opções de "Sai de" e "Entra em": carteiras e, numa transferência nova, a equipe e os membros. */
export function useTransferEndpoints({ wallets, sourceId, isEditing }: TransferEndpointsInput) {
    const { team } = useTeam();
    const { user } = useFinanceSession();
    const walletOptions = useMemo<EndpointOption[]>(() => wallets.map((wallet) => ({ ...toWalletEndpoint(wallet), meta: `R$ ${formatCurrencyBRL(wallet.balance)}` })), [wallets]);

    const canUseTeam = !isEditing && team && team.currentUserRole !== "viewer";
    const members: EndpointOption[] = canUseTeam
        ? team.members.filter((member) => member.uid !== user?.uid).map((member) => ({ id: teamMemberEndpoint(member.uid), label: `${member.displayName} · ${team.name}`, searchText: `${member.displayName} ${team.name}`, meta: "membro", person: { name: member.displayName, avatarImage: member.photoUrl, isTeam: false } }))
        : [];
    const from: EndpointOption[] = canUseTeam ? [...walletOptions, OUTSIDE, { id: TEAM_ENDPOINT, label: team.name, searchText: team.name, meta: "equipe", person: { name: team.name, avatarImage: team.avatarImage, isTeam: true } }, ...members] : [...walletOptions, OUTSIDE];
    // Uma ponta precisa ser carteira.
    const destinationWallets = walletOptions.filter((option) => option.id !== sourceId);
    const to = isOutsideEndpoint(sourceId) ? destinationWallets : [...destinationWallets, OUTSIDE, ...members];

    return { from, to, hasTeam: Boolean(canUseTeam) };
}
