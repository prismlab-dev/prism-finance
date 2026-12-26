import type { Meta, StoryObj } from "@storybook/react-vite";
import type { TeamExpenseEntry, TeamShareClaim, TeamSummary } from "../../../context/teamTypes";
import { TeamShareClaimModal } from "./TeamShareClaimModal";

const team: TeamSummary = { id: "story-team", name: "República Aurora", avatarImage: null, maxMembers: 6, currentUserRole: "editor", members: [], invites: [] };

const expense: TeamExpenseEntry = {
    transactionId: "t", groupId: "g", payerId: "marina", kind: "expense", mode: "equal", title: "Mercado da semana", amount: 309.9, date: "2026-12-20",
    status: "paid", fromMemberId: null, shares: [], note: null,
    category: { id: "c", name: "Alimentação", icon: null, color: "#fbbf24" },
};

const claim: TeamShareClaim = {
    payerId: "marina", groupId: "g", memberId: "rafael", note: "Fiz o Pix agora há pouco!", attachmentPath: "story/comprovante.jpg",
    attachmentName: "comprovante-pix-rafael.jpg", createdAt: "2026-12-24T12:00:00Z", paymentTransactionId: null,
};

const meta = {
    title: "Componentes/Modais/Comprovante de pagamento",
    component: TeamShareClaimModal,
    args: { team, expense, memberId: "rafael", amount: 154.95, claim: undefined, payerName: "Marina Costa", onSaved: () => undefined },
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof TeamShareClaimModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Vazio: Story = {};
export const Enviado: Story = { args: { claim } };
export const EnviadoSemAnexo: Story = { args: { claim: { ...claim, note: null, attachmentPath: null, attachmentName: null } } };
