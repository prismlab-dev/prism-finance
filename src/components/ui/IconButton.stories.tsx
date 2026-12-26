import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronLeft, MoreHorizontal, Trash2, X } from "lucide-react";
import { IconButton } from "./IconButton";

const meta = {
    title: "Componentes/UI/IconButton",
    component: IconButton,
    args: { "aria-label": "Fechar", children: <X size={15} /> },
    argTypes: { variant: { control: "inline-radio", options: ["outline", "ghost", "bare", "danger"] },
        size: { control: "inline-radio", options: ["xs", "sm", "md", "lg"] },
        shape: { control: "inline-radio", options: ["round", "square"] },
    },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Outline: Story = { args: { variant: "outline" } };
export const Ghost: Story = { args: { variant: "ghost", "aria-label": "Mês anterior", children: <ChevronLeft size={16} /> } };
export const Bare: Story = { args: { variant: "bare", shape: "square", size: "sm", "aria-label": "Baixar" } };
export const Danger: Story = { args: { variant: "danger", shape: "square", size: "sm", "aria-label": "Remover" } };
export const Disabled: Story = { args: { disabled: true } };
/** Anel de foco do design system (aparece só na navegação por teclado). */
export const Focado: Story = {
    args: { variant: "bare", shape: "square" },
    play: ({ canvasElement }) => canvasElement.querySelector("button")?.focus({ focusVisible: true } as FocusOptions),
};

export const Todas: Story = {
    render: (args) => (
        <div className="grid grid-cols-[repeat(5,auto)] items-center justify-start gap-3">
            {([["outline", <X size={15} />], ["ghost", <ChevronLeft size={16} />], ["bare", <MoreHorizontal size={16} />], ["danger", <Trash2 size={15} />]] as const).map(([variant, icon]) => (
                <div key={variant} className="contents">
                    {(["xs", "sm", "md", "lg"] as const).map((size) => (
                        <IconButton key={size} {...args} variant={variant} size={size} aria-label={variant}>{icon}</IconButton>
                    ))}
                    <IconButton {...args} variant={variant} shape="square" aria-label={variant}>{icon}</IconButton>
                </div>
            ))}
        </div>
    ),
};
