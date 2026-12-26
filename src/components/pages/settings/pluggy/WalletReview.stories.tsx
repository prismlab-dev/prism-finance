import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { getLocalDateFromOffset } from "../../../../lib/localDate";
import type { PluggyTransaction } from "../../../../lib/pluggyImport";
import { ModalPanel } from "../../../modal/ModalChrome";
import { WalletReview } from "./WalletReview";

const ACCOUNT_ID = "00000000-0000-0000-0000-000000000001";
const SAVINGS_ID = "00000000-0000-0000-0000-000000000002";

const move = (id: string, daysAgo: number, description: string, amount: number): PluggyTransaction => ({
    id, date: getLocalDateFromOffset(-daysAgo), description, amount, type: amount > 0 ? "CREDIT" : "DEBIT", status: "POSTED",
});

const TRANSACTIONS: Record<string, PluggyTransaction[]> = {
    [ACCOUNT_ID]: [
        move("a", 1, "Pix enviado", -350),
        // O mock classifica as linhas em ordem: nova, já importada, possível duplicada e apagada.
        move("c", 2, "Compra no débito Mercado", -54.2),
        move("e", 3, "Boleto Internet", -99.9),
        move("f", 3, "Tarifa", -12),
        move("b", 2, "Pix enviado Marina Souza", -1200),
    ],
    [SAVINGS_ID]: [move("d", 1, "Pix recebido", 350)],
};

const meta = {
    title: "Componentes/Configurações/WalletReview",
    component: WalletReview,
    parameters: { route: "/settings" },
    args: {
        account: { id: ACCOUNT_ID, type: "BANK", name: "Conta Corrente", number: "0934", balance: 4812.37 },
        wallet: { id: "wallet-conta", name: "Conta Corrente", balance: 6381.27 },
        others: [{ id: SAVINGS_ID, walletId: "wallet-poupanca" }],
        from: getLocalDateFromOffset(-10),
        header: null,
        onImported: fn(),
    },
    beforeEach: () => {
        const realFetch = globalThis.fetch;
        globalThis.fetch = async (input, init) => {
            if (!String(input instanceof Request ? input.url : input).includes("pluggy-pessoal")) return realFetch(input, init);
            const { accountId } = JSON.parse(String(init?.body));
            return new Response(JSON.stringify({ transactions: TRANSACTIONS[accountId] }), { headers: { "Content-Type": "application/json" } });
        };
        return () => {
            globalThis.fetch = realFetch;
        };
    },
    decorators: [
        (Story) => (
            <div className="mx-auto max-w-[1040px]">
                <ModalPanel className="p-0! sm:flex-row">
                    <Story />
                </ModalPanel>
            </div>
        ),
    ],
} satisfies Meta<typeof WalletReview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TransferenciasReconhecidas: Story = {};
