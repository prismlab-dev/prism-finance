import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Kbd } from "./Kbd";

const meta = {
    title: "Componentes/UI/Kbd",
    component: Kbd,
    args: { keys: ["⌘", "Enter"] },
} satisfies Meta<typeof Kbd>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Padrao: Story = {};
export const SoEnter: Story = { args: { keys: ["Enter"] } };

/** Teclas dentro dos botões, em cada variante. */
export const NosBotoes: Story = {
    render: () => (
        <div className="flex flex-col items-start gap-3">
            <div className="flex w-72 flex-col gap-2">
                <Button variant="ghost" className="h-10 w-full gap-2">Salvar e continuar <Kbd keys={["⌘", "Enter"]} /></Button>
                <Button variant="primary" className="h-10 w-full gap-2">Salvar <Kbd keys={["Enter"]} /></Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" className="gap-2">Buscar <Kbd keys={["⌘", "K"]} /></Button>
                <Button variant="danger" className="gap-2">Excluir <Kbd keys={["Del"]} /></Button>
                <Button variant="success" className="gap-2">Confirmar <Kbd keys={["Enter"]} /></Button>
                <Button variant="solid" className="gap-2">Entrar <Kbd keys={["Enter"]} /></Button>
            </div>
        </div>
    ),
};
