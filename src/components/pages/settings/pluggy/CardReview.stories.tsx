import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { getLocalDateFromOffset } from "../../../../lib/localDate";
import type { PluggyTransaction } from "../../../../lib/pluggyImport";
import { ModalPanel } from "../../../modal/ModalChrome";
import { CardReview } from "./CardReview";

const buy = (id: string, daysAgo: number, description: string, amount: number, over: Partial<PluggyTransaction> = {}): PluggyTransaction => ({
    id, date: getLocalDateFromOffset(-daysAgo), description, amount, type: "DEBIT", status: "PENDING", ...over,
});

const PURCHASES = [
    buy("a1", 3, "MERCADOLIVRE*MERCA01/04", 62.5),
    buy("a2", -28, "MERCADOLIVRE*MERCA02/04", 62.5),
    buy("b1", 4, "DECATHLON", 89.9, { installmentNumber: 3, totalInstallments: 10 }),
    buy("c1", 2, "MAGALU NOTEBOOK", 600, { installmentNumber: 3, totalInstallments: 6 }),
    buy("d1", 1, "NETFLIX.COM", 55.9),
    buy("d2", 31, "NETFLIX.COM", 55.9),
    buy("e1", 1, "PADARIA DO JOAO", 23.4),
];

const meta = {
    title: "Componentes/Configurações/CardReview",
    component: CardReview,
    parameters: { route: "/settings" },
    args: {
        account: { id: "00000000-0000-0000-0000-000000000001", type: "CREDIT", name: "Ultravioleta", number: "4821", balance: 2318.77 },
        cardId: "card-roxo",
        from: getLocalDateFromOffset(-20),
        header: null,
        onImported: fn(),
    },
    beforeEach: () => {
        const realFetch = globalThis.fetch;
        globalThis.fetch = async (input, init) =>
            String(input instanceof Request ? input.url : input).includes("pluggy-pessoal")
                ? new Response(JSON.stringify({ transactions: PURCHASES }), { headers: { "Content-Type": "application/json" } })
                : realFetch(input, init);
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
} satisfies Meta<typeof CardReview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SeriesReconhecidas: Story = {};
