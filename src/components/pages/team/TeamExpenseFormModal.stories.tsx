import type { Meta, StoryObj } from "@storybook/react-vite";
import type { TeamSummary } from "../../../context/teamTypes";
import { SAMPLE_TRANSACTIONS, SAMPLE_USER } from "../../../stories/mocks/sampleFinance";
import { TeamExpenseFormModal } from "./TeamExpenseFormModal";

const member = (uid: string, displayName: string) => ({ uid, displayName, email: null, photoUrl: null, role: "editor" as const, joinedAt: "2026-01-01" });

const team: TeamSummary = {
    id: "story-team",
    name: "Prism Labs",
    avatarImage: null,
    maxMembers: 6,
    currentUserRole: "owner",
    members: [member(SAMPLE_USER.uid, "Você Mesmo"), member("ana", "Ana Souza"), member("bruno", "Bruno Lima")],
    invites: [],
};

const claim = { payerId: SAMPLE_USER.uid, groupId: "g", memberId: "bruno", note: "Mandei o Pix agora.", attachmentPath: null, attachmentName: null, createdAt: "2026-12-20T12:00:00Z", paymentTransactionId: null };

const meta = {
    title: "Componentes/Modais/Despesa da equipe",
    component: TeamExpenseFormModal,
    args: { team, onSaved: () => undefined },
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof TeamExpenseFormModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NovaDespesa: Story = {};
export const NovaReceita: Story = { args: { kind: "income" } };
export const VindaDaTransferencia: Story = { args: { kind: "income", prefill: { amount: 900, date: "2026-12-20", walletId: "", title: "Projeto do cliente" } } };
export const EditandoComAcertos: Story = {
    args: {
        transaction: SAMPLE_TRANSACTIONS[0],
        shareStatus: [
            { memberId: "ana", amount: 40, paid: true, settled: 0 },
            { memberId: "bruno", amount: 40, paid: false, settled: 0, claim },
        ],
    },
};
export const ReceitaComRepasses: Story = {
    args: {
        kind: "income",
        transaction: SAMPLE_TRANSACTIONS[0],
        shareStatus: [
            { memberId: "ana", amount: 450, paid: true, settled: 0 },
            { memberId: "bruno", amount: 630, paid: false, settled: 0 },
        ],
    },
};
