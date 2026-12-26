/** Pontas da transferência que não são carteira: "team:" (a equipe) ou "team:<uid>" (um membro). */
const PREFIX = "team:";

export const TEAM_ENDPOINT = PREFIX;

export function teamMemberEndpoint(memberId: string): string {
    return `${PREFIX}${memberId}`;
}

export function isTeamEndpoint(id: string | null | undefined): boolean {
    return Boolean(id?.startsWith(PREFIX));
}

export function endpointMemberId(id: string): string {
    return id.slice(PREFIX.length);
}
