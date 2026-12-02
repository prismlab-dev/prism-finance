import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Header } from "./Header";
import { CreateTransaction } from "./Form";
import { HeaderMetricsRow } from "./header/HeaderMetricsRow";
import { HeaderNotifications } from "./header/HeaderNotifications";
import { HeaderProfileMenu } from "./header/HeaderProfileMenu";
import { HeaderSearchTrigger } from "./header/HeaderSearchTrigger";

const meta = { title: "Componentes/Cabeçalho/Topo do app", parameters: { layout: "fullscreen" } } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const TopoClassico: Story = { name: "Header — clássico", render: () => <Header onOpenSidebar={fn()} /> };
export const TopoLumen: Story = { name: "Header — Lumen", render: () => <Header onOpenSidebar={fn()} layout="lumen" /> };
export const Metricas: Story = {
    name: "HeaderMetricsRow",
    render: () => <HeaderMetricsRow amounts={{ balance: 48340, despesas: 4320.5, pendingInvoices: 1980, receitas: 8010 }} />,
};
export const Notificacoes: Story = { name: "HeaderNotifications", render: () => <HeaderNotifications /> };
export const MenuDoPerfil: Story = {
    name: "HeaderProfileMenu",
    render: () => <HeaderProfileMenu userName="Marina Souza" userPhotoUrl={null} onOpenSettings={fn()} onSignOut={async () => undefined} />,
};
export const GatilhoDeBusca: Story = { name: "HeaderSearchTrigger", render: () => <HeaderSearchTrigger /> };
export const FormularioDeDespesa: Story = { name: "CreateTransaction — despesa", render: () => <div className="h-[640px] w-[480px]"><CreateTransaction type="spending" /></div> };
