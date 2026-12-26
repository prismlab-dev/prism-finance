import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Wallet, WishItem } from "../../../context/FinanceContext";
import { GoalCompleteModal } from "./GoalCompleteModal";
import { GoalMoneyModal } from "./GoalMoneyModal";
import { GoalWalletsPanel } from "./GoalWalletsPanel";
import type { GoalView } from "./useGoalsPage";

const wallet = (id: string, name: string, balance: number) => ({ id, name, balance }) as Wallet;
const goal = (id: string, description: string, value: number): WishItem => ({
    id, userId: null, value, categoryId: "", priority: 2, description, link: null, imageUrl: null, isActive: true, createdAt: "2026-01-01",
    targetMonth: null, startMonth: null, status: "active", completedAt: null, paidAmount: null, completionTransactionId: null, countsInHeader: null, movements: [],
});
// Carteiras do MockFinanceProvider, para o modal achar nome e saldo.
const view = (item: WishItem, byWallet: Record<string, number>): GoalView => {
    const wallets = Object.entries(byWallet).map(([walletId, amount]) => ({ walletId, reserved: amount, deducted: 0, balance: amount }));
    const reserved = wallets.reduce((sum, entry) => sum + entry.reserved, 0);
    return { goal: item, balance: reserved, reserved, wallets, feasibility: { monthly: null, fits: true, shortfall: 0, suggestions: [] } };
};

const c6 = wallet("c6", "C6 Bank", 3160);
const washer = view(goal("lava", "Lava e seca", 3200), { "wallet-poupanca": 100 });
const trip = view(goal("japao", "Viagem ao Japão", 12000), { "wallet-poupanca": 620, "wallet-conta": 200 });

const meta = { title: "Componentes/Metas: guardar e carteiras" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Carteiras: Story = {
    render: () => (
        <div className="max-w-80">
            <GoalWalletsPanel
                colorById={new Map([["japao", "#60a5fa"], ["lava", "#34d399"], ["mac", "#f472b6"]])}
                sections={[
                    { wallet: c6, goals: [trip, washer], visibleGoals: [trip, washer], free: 2240 },
                    { wallet: wallet("nu", "Nubank", 11500), goals: [view(goal("mac", "MacBook", 13900), { nu: 12150 })], visibleGoals: [], free: -650 },
                ]}
            />
        </div>
    ),
};
export const Adicionar: Story = { render: () => <GoalMoneyModal view={washer} direction="save" /> };
export const Tirar: Story = { render: () => <GoalMoneyModal view={trip} direction="withdraw" /> };
export const TirarSemDinheiro: Story = { name: "Tirar, sem dinheiro guardado", render: () => <GoalMoneyModal view={view(goal("vazia", "Bicicleta", 2500), {})} direction="withdraw" /> };
export const Concluir: Story = { render: () => <GoalCompleteModal view={trip} /> };
