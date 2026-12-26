import { useMemo } from "react";
import { useFinanceSession, type Wallet } from "../../context/FinanceContext";
import { useTeam } from "../../context/team/TeamContext";
import type { ComboboxOptionBase } from "./SingleSelectCombobox";
import { isTeamEndpoint, TEAM_ENDPOINT, teamMemberEndpoint } from "./teamTransfer";
import { formatCurrencyBRL } from "./transactionView";

/** `meta` é o texto à direita: saldo da carteira, "equipe" ou "membro". */
export interface EndpointOption extends ComboboxOptionBase { meta: string }

interface TransferEndpointsInput {
    wallets: Wallet[];
    sourceId: string;
    isEditing: boolean;
}

/** Opções de "Sai de" e "Entra em": carteiras e, numa transferência nova, a equipe e os membros. */
export function useTransferEndpoints({ wallets, sourceId, isEditing }: TransferEndpointsInput) {
    const { team } = useTeam();
    const { user } = useFinanceSession();
    const walletOptions = useMemo<EndpointOption[]>(() => wallets.map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, meta: `R$ ${formatCurrencyBRL(wallet.balance)}` })), [wallets]);

    const canUseTeam = !isEditing && team && team.currentUserRole !== "viewer";
    const members: EndpointOption[] = canUseTeam
        ? team.members.filter((member) => member.uid !== user?.uid).map((member) => ({ id: teamMemberEndpoint(member.uid), label: `${member.displayName} · ${team.name}`, searchText: `${member.displayName} ${team.name}`, meta: "membro" }))
        : [];
    const from: EndpointOption[] = canUseTeam ? [...walletOptions, { id: TEAM_ENDPOINT, label: team.name, searchText: team.name, meta: "equipe" }, ...members] : walletOptions;
    // Uma ponta precisa ser carteira.
    const destinationWallets = walletOptions.filter((option) => option.id !== sourceId);
    const to = isTeamEndpoint(sourceId) ? destinationWallets : [...destinationWallets, ...members];

    return { from, to, hasTeam: Boolean(canUseTeam) };
}
