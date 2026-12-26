import { NO_WALLET_ID } from "../../context/FinanceContext";

/** Pontas da transferência que não são carteira: "team:" (a equipe) ou "team:<uid>" (um membro). */
const PREFIX = "team:";

export const TEAM_ENDPOINT = PREFIX;

export function teamMemberEndpoint(memberId: string): string {
    return `${PREFIX}${memberId}`;
}

export function isTeamEndpoint(id: string | null | undefined): boolean {
    return Boolean(id?.startsWith(PREFIX));
}

/** Equipe, membro ou "Nenhuma carteira": a outra ponta precisa ser carteira. */
export function isOutsideEndpoint(id: string | null | undefined): boolean {
    return id === NO_WALLET_ID || isTeamEndpoint(id);
}

export function endpointMemberId(id: string): string {
    return id.slice(PREFIX.length);
}
