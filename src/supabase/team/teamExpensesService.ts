import type { TeamBalance, TeamExpenseEntry, TeamExpensesView, TeamShareClaim } from "../../context/teamTypes";
import { getSupabaseClient } from "../supabaseClient";

interface TeamExpenseRow {
    transaction_id: string;
    group_id: string;
    payer_id: string;
    kind: "expense" | "income" | "settlement";
    mode: TeamExpenseEntry["mode"];
    title: string;
    amount: number | string;
    scheduled_date: string;
    status: string;
    from_member_id: string | null;
    shares: { memberId: string; amount: number | string; paid?: boolean; settled?: number | string }[];
    category_id: string | null;
    category_name: string | null;
    category_icon: string | null;
    category_color: string | null;
    /** Bloco de dados da equipe (migration 040); sem carteira, cartão ou saldo. */
    team_expense?: { note?: unknown } | null;
}

interface TeamExpensesRow {
    expenses: TeamExpenseRow[];
    balances: { member_id: string; net: number | string }[];
}

function fromExpenseRow(row: TeamExpenseRow): TeamExpenseEntry {
    return {
        transactionId: row.transaction_id,
        groupId: row.group_id,
        payerId: row.payer_id,
        kind: row.kind,
        mode: row.mode,
        title: row.title,
        amount: Number(row.amount),
        date: row.scheduled_date,
        status: row.status,
        fromMemberId: row.from_member_id,
        shares: (row.shares ?? []).map((share) => ({ memberId: share.memberId, amount: Number(share.amount), paid: share.paid === true, settled: Number(share.settled ?? 0) })),
        category: row.category_id && row.category_name
            ? { id: row.category_id, name: row.category_name, icon: row.category_icon, color: row.category_color }
            : null,
        note: typeof row.team_expense?.note === "string" && row.team_expense.note.trim() ? row.team_expense.note : null,
    };
}

interface TeamShareClaimRow {
    payer_id: string;
    group_id: string;
    member_id: string;
    note: string | null;
    attachment_path: string | null;
    attachment_name: string | null;
    created_at: string;
    payment_transaction_id: string | null;
}

const PROOFS_BUCKET = "team-share-proofs";

export async function loadTeamExpenses(teamId: string): Promise<TeamExpensesView> {
    const client = getSupabaseClient();
    const [result, claimsResult] = await Promise.all([
        client.rpc("get_team_expenses", { target_team_id: teamId }),
        client.from("team_share_claims").select("payer_id, group_id, member_id, note, attachment_path, attachment_name, created_at, payment_transaction_id").eq("team_id", teamId),
    ]);
    if (result.error) throw result.error;
    if (claimsResult.error) throw claimsResult.error;
    const row = (result.data ?? { expenses: [], balances: [] }) as TeamExpensesRow;
    return {
        expenses: (row.expenses ?? []).map(fromExpenseRow),
        balances: (row.balances ?? []).map((balance): TeamBalance => ({ memberId: balance.member_id, net: Number(balance.net) })),
        claims: ((claimsResult.data ?? []) as TeamShareClaimRow[]).map((claim): TeamShareClaim => ({
            payerId: claim.payer_id,
            groupId: claim.group_id,
            memberId: claim.member_id,
            note: claim.note,
            attachmentPath: claim.attachment_path,
            attachmentName: claim.attachment_name,
            createdAt: claim.created_at,
            paymentTransactionId: claim.payment_transaction_id,
        })),
    };
}

interface CreateTeamShareClaimParams {
    teamId: string;
    payerId: string;
    groupId: string;
    memberId: string;
    note: string;
    file: File | null;
}

/** Avisa que a parte foi mandada; o comprovante sobe antes, na pasta do membro. */
export async function createTeamShareClaim({ teamId, payerId, groupId, memberId, note, file }: CreateTeamShareClaimParams): Promise<void> {
    const client = getSupabaseClient();
    let attachmentPath: string | null = null;
    if (file) {
        attachmentPath = `${teamId}/${memberId}/${groupId}-${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const upload = await client.storage.from(PROOFS_BUCKET).upload(attachmentPath, file, { contentType: file.type || undefined });
        if (upload.error) throw upload.error;
    }
    const result = await client.from("team_share_claims").insert({
        team_id: teamId,
        payer_id: payerId,
        group_id: groupId,
        member_id: memberId,
        note: note.trim() || null,
        attachment_path: attachmentPath,
        attachment_name: file?.name.slice(0, 200) ?? null,
    });
    if (result.error) {
        if (attachmentPath) await client.storage.from(PROOFS_BUCKET).remove([attachmentPath]);
        throw result.error;
    }
}

/** Liga o aviso à despesa pessoal que quem avisou lançou para pagar a parte. */
export async function linkTeamShareClaimPayment(teamId: string, claim: Pick<TeamShareClaim, "payerId" | "groupId" | "memberId">, transactionId: string): Promise<void> {
    const result = await getSupabaseClient().from("team_share_claims").update({ payment_transaction_id: transactionId })
        .eq("team_id", teamId).eq("payer_id", claim.payerId).eq("group_id", claim.groupId).eq("member_id", claim.memberId);
    if (result.error) throw result.error;
}

/** Cancela (quem avisou) ou recusa (quem criou a despesa) o aviso. */
export async function cancelTeamShareClaim(teamId: string, claim: TeamShareClaim): Promise<void> {
    const client = getSupabaseClient();
    const result = await client.from("team_share_claims").delete()
        .eq("team_id", teamId).eq("payer_id", claim.payerId).eq("group_id", claim.groupId).eq("member_id", claim.memberId);
    if (result.error) throw result.error;
    // ponytail: na recusa o arquivo fica no storage (só o membro apaga a própria pasta); limpar por job se crescer.
    if (claim.attachmentPath) await client.storage.from(PROOFS_BUCKET).remove([claim.attachmentPath]);
}

/** Link temporário do comprovante (o bucket é privado). */
export async function teamShareProofUrl(path: string): Promise<string> {
    const result = await getSupabaseClient().storage.from(PROOFS_BUCKET).createSignedUrl(path, 600);
    if (result.error) throw result.error;
    return result.data.signedUrl;
}

export async function openTeamShareProof(path: string): Promise<void> {
    window.open(await teamShareProofUrl(path), "_blank", "noopener,noreferrer");
}

export async function removeTeamExpense(teamId: string, payerId: string, groupId: string): Promise<void> {
    const result = await getSupabaseClient().rpc("remove_team_expense", { target_team_id: teamId, target_payer_id: payerId, target_group_id: groupId });
    if (result.error) throw result.error;
}
