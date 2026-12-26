import type { Meta, StoryObj } from "@storybook/react-vite";
import type { WishItem } from "../../../context/FinanceContext";
import { GoalDetailsAside } from "./GoalDetailsAside";
import type { GoalView } from "./useGoalsPage";

const goal: WishItem = {
    id: "japao",
    userId: null,
    value: 128450,
    categoryId: "",
    priority: 3,
    description: "Viagem ao Japão",
    link: "https://www.decolar.com/passagens",
    imageUrl: null,
    isActive: true,
    createdAt: "2026-01-14",
    targetMonth: "2029-03",
    startMonth: null,
    status: "active",
    completedAt: null,
    paidAmount: null,
    completionTransactionId: null,
    countsInHeader: null,
    movements: [],
};
const view: GoalView = {
    goal,
    balance: 9200,
    reserved: 9200,
    wallets: [
        { walletId: "wallet-poupanca", reserved: 8000, deducted: 0, balance: 8000 },
        { walletId: "wallet-conta", reserved: 1200, deducted: 0, balance: 1200 },
    ],
    feasibility: { monthly: null, fits: true, shortfall: 0, suggestions: [] },
};

const meta = {
    title: "Componentes/Metas: detalhes",
    component: GoalDetailsAside,
    args: { view, color: "#60a5fa" },
    decorators: [
        (Story) => (
            <div className="max-w-[300px]">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof GoalDetailsAside>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Completa: Story = {};
export const SemDinheiroNemLink: Story = {
    args: { view: { ...view, goal: { ...goal, link: null, targetMonth: null, startMonth: null, priority: 1 }, balance: 0, reserved: 0, wallets: [] } },
};
