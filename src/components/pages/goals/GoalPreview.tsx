import { useEffect, useState } from "react";
import { useFinanceCategories, type WishItem } from "../../../context/FinanceContext";
import { getCategoryIconComponent } from "../../../lib/categoryIcons";

type GoalMarkFields = Pick<WishItem, "imageUrl" | "categoryId">;

/** Foto da meta ou, sem foto (ou com link quebrado), o ícone da categoria. */
function GoalMark({ goal }: { goal: GoalMarkFields }) {
    const category = useFinanceCategories().find((item) => item.id === goal.categoryId);
    const [imageError, setImageError] = useState(false);
    useEffect(() => setImageError(false), [goal.imageUrl]);

    if (goal.imageUrl && !imageError) {
        return <img src={goal.imageUrl} alt="" onError={() => setImageError(true)} className="h-10 w-10 shrink-0 rounded-lg object-cover" />;
    }
    const Icon = getCategoryIconComponent(category?.icon, "expense");
    const color = category?.color ?? "#64748B";
    return (
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ color, backgroundColor: `${color}26` }}>
            <Icon size={18} />
        </span>
    );
}

/** Cartão da meta no "Como vai ficar", com o valor embaixo para o nome não ser cortado. No celular o nome já está na tela. */
export function GoalPreviewItem({ goal, title, sub, value }: { goal: GoalMarkFields; title: string; sub: string; value: string }) {
    return (
        <div className="hidden shrink-0 items-start gap-2.5 rounded-xl border border-white/[0.08] bg-surface p-3 sm:flex">
            <GoalMark goal={goal} />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{title}</p>
                <p className="truncate text-xs text-white/40">{sub}</p>
                <p className="mt-1 font-mono text-[13px]">{value}</p>
            </div>
        </div>
    );
}

/** Barra do guardado: o que já havia em cinza, o que entra agora em teal. */
export function GoalProgressBar({ before, after, target, note }: { before: number; after: number; target: number; note: string }) {
    if (!(target > 0)) return null;
    const ratio = (value: number) => Math.min(Math.max(value / target, 0), 1);
    const share = (value: number) => `${ratio(value) * 100}%`;
    return (
        <div className="shrink-0">
            <div className="relative h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
                <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: share(after) }} />
                <span className="absolute inset-y-0 left-0 bg-neutral-500" style={{ width: share(Math.min(before, after)) }} />
            </div>
            <div className="mt-1.5 flex justify-between gap-2 text-[11px] text-white/40">
                <span>{Math.round(ratio(after) * 100)}% guardado</span>
                <span>{note}</span>
            </div>
        </div>
    );
}
