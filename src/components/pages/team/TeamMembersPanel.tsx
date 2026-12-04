import { UserPlus, X } from "lucide-react";
import { Button } from "../../ui/Button";
import { useFinanceSession } from "../../../context/FinanceContext";
import { useModal } from "../../../context/ModalContext";
import { useTeam } from "../../../context/team/TeamContext";
import { TEAM_ROLE_DESCRIPTIONS, TEAM_ROLE_LABELS, canManageTeam } from "../../../context/team/teamLabels";
import type { TeamRole, TeamSummary } from "../../../context/teamTypes";
import { createSupabaseTeamInvite, removeSupabaseTeamMember, updateSupabaseTeamMemberRole } from "../../../supabase/team";
import { BeneficiaryAvatar } from "../../common/BeneficiaryAvatar";
import { ConfirmActionModal } from "../../modal/ConfirmActionModal";
import { SettingsFeedback } from "../settings/SettingsSection";
import { assignableTeamRoles, canManageMember } from "../settings/TeamMembersList";
import { TeamRoleSelect } from "../settings/TeamRoleSelect";
import { useTeamActionRunner } from "../settings/TeamSettingsTab";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" });

const ROLE_ORDER: TeamRole[] = ["owner", "admin", "member", "viewer"];

/** Mesma linguagem das etiquetas de status das transações, uma cor por papel. */
const ROLE_BADGE_CLASS: Record<TeamRole, string> = {
    owner: "border-amber-400/30 bg-amber-500/10 text-amber-200",
    admin: "border-violet-400/30 bg-violet-500/10 text-violet-200",
    member: "border-sky-400/25 bg-sky-500/10 text-sky-200",
    viewer: "border-slate-400/25 bg-slate-500/10 text-slate-200",
};

const CELL = "overflow-hidden whitespace-nowrap border-b border-white/[0.04] px-3 py-2.5";

function CurrentUserTag() {
    return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px]/3 font-medium text-emerald-200">
            Você
        </span>
    );
}

export function TeamMembersPanel({ team }: { team: TeamSummary }) {
    const { user } = useFinanceSession();
    const { refreshTeam } = useTeam();
    const { openModal } = useModal();
    const { feedback, busy, run } = useTeamActionRunner(refreshTeam);
    const isManager = canManageTeam(team.currentUserRole);
    const roles = assignableTeamRoles(team.currentUserRole);
    const members = [...team.members].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.displayName.localeCompare(b.displayName, "pt-BR"));
    const isFull = team.members.length >= team.maxMembers;
    const fillPercent = Math.min(100, (team.members.length / team.maxMembers) * 100);

    return (
        <section className="grid items-start gap-4 pb-10 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0 space-y-4">
                <SettingsFeedback feedback={feedback} />

                <div className="min-w-0 rounded-2xl pt-2 finance-surface">
                    <div className="elegant-scrollbar min-w-0 overflow-x-auto px-2 pb-2">
                        <table className="finance-table w-full min-w-[32rem] border-separate border-spacing-0 text-sm text-white/85">
                            <thead>
                                <tr>
                                    <th scope="col" className="px-3 text-left">Pessoa</th>
                                    <th scope="col" className="px-3 text-left">Papel</th>
                                    <th scope="col" className="hidden px-3 text-left md:table-cell">Entrou em</th>
                                    {isManager ? <th scope="col" className="w-12 px-3"><span className="sr-only">Ações</span></th> : null}
                                </tr>
                            </thead>
                            <tbody>
                                {members.map((member) => {
                                    const isCurrentUser = member.uid === user?.uid;
                                    const canManage = canManageMember(team.currentUserRole, member, isCurrentUser);

                                    return (
                                        <tr key={member.uid} className={isCurrentUser ? "bg-emerald-500/[0.03]" : undefined}>
                                            <td className={CELL}>
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <BeneficiaryAvatar
                                                        beneficiary={{ name: member.displayName, avatarImage: member.photoUrl, avatarColor: "#374151" }}
                                                        className="h-8 w-8 shrink-0 rounded-full"
                                                        textClassName="text-xs font-semibold text-white"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex min-w-0 items-center gap-2">
                                                            <span className="truncate text-[14px] font-medium text-white">{member.displayName}</span>
                                                            {isCurrentUser ? <CurrentUserTag /> : null}
                                                        </div>
                                                        <p className="truncate text-xs text-white/40">{member.email ?? "E-mail indisponível"}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className={CELL}>
                                                {canManage && member.role !== "owner" ? (
                                                    <div className="w-36">
                                                        <TeamRoleSelect
                                                            label={`Papel de ${member.displayName}`}
                                                            value={member.role}
                                                            roles={roles}
                                                            disabled={busy}
                                                            menuWidth={288}
                                                            onChange={(role) => void run(() => updateSupabaseTeamMemberRole(team.id, member.uid, role), `${member.displayName} agora é ${TEAM_ROLE_LABELS[role].toLowerCase()}.`)}
                                                        />
                                                    </div>
                                                ) : (
                                                    <span
                                                        title={member.role === "owner" ? "Tem todas as permissões." : TEAM_ROLE_DESCRIPTIONS[member.role]}
                                                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px]/4 font-medium ${ROLE_BADGE_CLASS[member.role]}`}
                                                    >
                                                        {TEAM_ROLE_LABELS[member.role]}
                                                    </span>
                                                )}
                                            </td>
                                            <td className={`${CELL} hidden text-white/55 md:table-cell`}>{dateFormatter.format(new Date(member.joinedAt))}</td>
                                            {isManager ? (
                                                <td className={`${CELL} text-right`}>
                                                    {canManage ? (
                                                        <Button variant="danger" size="lg"
                                                            type="button"
                                                            disabled={busy}
                                                            aria-label={`Remover ${member.displayName}`}
                                                            title="Remover da equipe"
                                                            onClick={() => openModal(
                                                                <ConfirmActionModal
                                                                    title={`Remover ${member.displayName.split(" ")[0]}?`}
                                                                    description={`${member.displayName} perde o acesso às finanças da equipe.`}
                                                                    confirmLabel="Remover da equipe"
                                                                    onConfirm={() => void run(() => removeSupabaseTeamMember(team.id, member.uid), `${member.displayName} saiu da equipe.`)}
                                                                />,
                                                            )}
                                                        >
                                                            <X size={15} aria-hidden />
                                                        </Button>
                                                    ) : null}
                                                </td>
                                            ) : null}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <aside className="rounded-2xl p-4 finance-surface">
                <h2 className="text-sm font-medium text-white/60">Membros</h2>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-white">
                    {team.members.length} <span className="text-base font-normal text-white/40">de {team.maxMembers}</span>
                </p>
                <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
                    <span className="block h-full rounded-full bg-white/50" style={{ width: `${fillPercent}%` }} />
                </span>
                <p className="mt-2 text-xs text-white/40">{isFull ? "A equipe está cheia." : `${team.maxMembers - team.members.length} vagas livres`}</p>
                {isManager ? (
                    <Button
                        variant="success"
                        size="lg"
                        type="button"
                        className="mt-4 w-full"
                        disabled={busy || isFull}
                        onClick={() =>
                            void run(
                                async () => navigator.clipboard?.writeText((await createSupabaseTeamInvite(team.id, "member")).code).catch(() => undefined),
                                "Convite gerado e copiado para a área de transferência.",
                            )
                        }
                    >
                        <UserPlus size={16} aria-hidden />
                        Criar convite
                    </Button>
                ) : null}
            </aside>
        </section>
    );
}
