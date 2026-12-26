import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ColorPanel, ColorPicker } from "./ColorPicker";

const meta = {
    title: "Componentes/Campos/ColorPicker",
    component: ColorPicker,
    args: { ariaLabel: "Cor da carteira", value: "#34D399", onChange: () => undefined },
    render: (args) => {
        const [color, setColor] = useState(args.value);
        return (
            <div className="max-w-sm">
                <ColorPicker {...args} value={color} onChange={setColor} />
            </div>
        );
    },
} satisfies Meta<typeof ColorPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Personalizada: Story = { args: { value: "#3DD6C3" } };
export const Disabled: Story = { args: { disabled: true } };
export const Painel: Story = {
    render: (args) => {
        const [color, setColor] = useState(args.value);
        return (
            <div className="w-60">
                <ColorPanel value={color} onChange={setColor} />
            </div>
        );
    },
};
