import { getCategoryIconComponent } from "../../../lib/categoryIcons";

/** Quadrado com o ícone do orçamento (ou da categoria), tingido com a cor quando há uma. */
export function BudgetIconTile({ iconName, color }: { iconName: string; color: string | null }) {
    const Icon = getCategoryIconComponent(iconName, "expense");

    return (
        <span aria-hidden="true" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/55" style={color ? { color, backgroundColor: `${color}24` } : undefined}>
            <Icon size={17} />
        </span>
    );
}
