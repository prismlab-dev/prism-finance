import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, ChevronDown, Download, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "./Button";
import { Kbd } from "./Kbd";

const meta = {
    title: "Componentes/UI/Button",
    component: Button,
    args: { children: "Salvar" },
    argTypes: {
        variant: { control: "inline-radio", options: ["primary", "secondary", "success", "danger", "solid", "ghost", "link"] },
        size: { control: "inline-radio", options: ["sm", "md", "lg"] },
        shape: { control: "inline-radio", options: ["rounded", "pill"] },
    },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { variant: "primary", children: "Salvar despesa" } };
export const Secondary: Story = { args: { variant: "secondary", children: "Cancelar" } };
export const Success: Story = { args: { variant: "success", children: "Confirmar" } };
export const Danger: Story = { args: { variant: "danger", children: "Excluir" } };
export const Solid: Story = { args: { variant: "solid", size: "lg", children: "Entrar" } };
export const Ghost: Story = { args: { variant: "ghost", children: "Voltar" } };
export const Link: Story = { args: { variant: "link", children: "Esqueci minha senha" } };
export const SmallPill: Story = { args: { variant: "secondary", size: "sm", shape: "pill", children: "Mostrar inativos" } };
export const Disabled: Story = { args: { variant: "success", disabled: true } };
export const WithIcon: Story = {
    args: { variant: "primary", children: (<><Plus size={15} /> Novo orçamento</>) },
};

export const AllVariants: Story = {
    render: (args) => (
        <div className="flex flex-wrap items-center gap-3">
            <Button {...args} variant="primary">Criar meta</Button>
            <Button {...args} variant="secondary">Cancelar</Button>
            <Button {...args} variant="success">Confirmar</Button>
            <Button {...args} variant="danger">Excluir</Button>
            <Button {...args} variant="solid">Continuar</Button>
            <Button {...args} variant="ghost">Voltar</Button>
            <Button {...args} variant="link">Esqueci</Button>
        </div>
    ),
};

/** Padrão, desabilitado e carregando das variantes mais usadas; hover, pressionado e foco aparecem ao interagir. */
export const Estados: Story = {
    render: (args) => (
        <div className="grid grid-cols-[repeat(3,auto)] items-center justify-start gap-3">
            {(["primary", "secondary", "ghost", "danger"] as const).map((variant) => (
                <div key={variant} className="contents">
                    <Button {...args} variant={variant}>Salvar</Button>
                    <Button {...args} variant={variant} disabled>Salvar</Button>
                    <Button {...args} variant={variant} disabled><Loader2 size={15} className="animate-spin" /> Salvando</Button>
                </div>
            ))}
        </div>
    ),
};

export const ComIconeEAtalho: Story = {
    render: (args) => (
        <div className="flex flex-col items-start gap-3">
            <div className="flex flex-wrap items-center gap-3">
                <Button {...args} variant="primary"><Plus size={15} /> Nova transação</Button>
                <Button {...args} variant="secondary"><Download size={15} /> Exportar</Button>
                <Button {...args} variant="secondary">Dezembro <ChevronDown size={15} /></Button>
                <Button {...args} variant="success"><Check size={15} /> Salvo!</Button>
                <Button {...args} variant="danger"><Trash2 size={15} /> Excluir todas</Button>
            </div>
            <div className="flex w-72 flex-col gap-2">
                <Button {...args} variant="ghost">Salvar e continuar <Kbd keys={["⌘", "Enter"]} /></Button>
                <Button {...args} variant="primary">Salvar <Kbd keys={["Enter"]} /></Button>
            </div>
            <div className="flex items-center gap-3">
                {(["sm", "md", "lg"] as const).map((size) => (
                    <Button key={size} {...args} variant="primary" size={size}><Plus size={size === "sm" ? 13 : 15} /> {size}</Button>
                ))}
            </div>
        </div>
    ),
};
