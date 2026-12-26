import type { Meta, StoryObj } from "@storybook/react-vite";
import { SAMPLE_SNAPSHOT } from "../../stories/mocks/sampleFinance";
import { NO_WALLET_OPTION, toWalletEndpoint, WalletEndpointContent } from "./WalletEndpoint";

const meta = {
    title: "Componentes/Transações/WalletEndpoint",
    component: WalletEndpointContent,
    args: { option: NO_WALLET_OPTION },
} satisfies Meta<typeof WalletEndpointContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NenhumaCarteira: Story = {};
export const Carteira: Story = { args: { option: toWalletEndpoint(SAMPLE_SNAPSHOT.wallets[0]) } };
