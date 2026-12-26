import type { Meta, StoryObj } from "@storybook/react-vite";
import { SAMPLE_SNAPSHOT } from "../../../stories/mocks/sampleFinance";
import { InvoiceReceipt } from "./InvoiceReceipt";

const invoice = SAMPLE_SNAPSHOT.creditCardInvoices.find((item) => item.totalAmount > item.paidAmount) ?? SAMPLE_SNAPSHOT.creditCardInvoices[0];

const meta = { title: "Componentes/ReciboDaFatura", component: InvoiceReceipt, args: { invoice, payment: 100 } } satisfies Meta<typeof InvoiceReceipt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Parcial: Story = {};
export const ValorInvalido: Story = { args: { payment: null } };
