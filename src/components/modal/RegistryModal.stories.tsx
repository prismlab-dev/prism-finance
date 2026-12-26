import type { Meta, StoryObj } from "@storybook/react-vite";
import { SheetGroup } from "../transactions/TransactionSheet";
import { ImageRow } from "./ImageRow";
import { NameInput, PreviewFigure, PreviewItem, RegistryModal } from "./RegistryModal";

const meta = {
    title: "Componentes/Modais/Moldura de cadastro",
    component: RegistryModal,
    args: {
        title: "Nova carteira",
        submitting: false,
        onSubmit: () => undefined,
        onContinue: () => undefined,
        preview: (
            <>
                <PreviewItem mark={<span className="h-8 w-8 shrink-0 rounded-lg bg-white/20" />} title="Conta conjunta" sub="carteira" value="R$ 3.250,00" />
                <PreviewFigure label="Saldo total" value="R$ 11.630,12" sub="era R$ 8.380,12" />
            </>
        ),
        children: (
            <>
                <NameInput label="Nome da carteira" value="Conta conjunta" onChange={() => undefined} />
                <SheetGroup title="Aparência">
                    <ImageRow label="Ícone" image={null} emptyText="Padrão da carteira" onChange={() => undefined} onBusyChange={() => undefined} />
                </SheetGroup>
            </>
        ),
    },
    parameters: { layout: "padded" },
} satisfies Meta<typeof RegistryModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Erro: Story = { args: { error: "Informe o saldo inicial da carteira." } };
export const Salvando: Story = { args: { submitting: true } };
export const SemNome: Story = { args: { submitDisabled: true } };
