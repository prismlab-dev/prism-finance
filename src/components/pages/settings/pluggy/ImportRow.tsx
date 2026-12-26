import type { ReactNode } from "react";
import { formatCurrency } from "../../../../lib/formatters";
import { Switch } from "../../../ui/Switch";

export function ImportSection({ title, aside, children }: { title: string; aside: string; children: ReactNode }) {
    return (
        <section>
            <h3 className="mb-1.5 flex justify-between gap-3 px-1 text-[11px] uppercase tracking-[0.08em] text-white/40">
                <span>{title}</span>
                <span className="normal-case tracking-normal">{aside}</span>
            </h3>
            <ul className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08]">{children}</ul>
        </section>
    );
}

interface ImportRowProps {
    title: string;
    date: string;
    detail?: string;
    amount: number;
    checked: boolean;
    disabled?: boolean;
    onToggle: () => void;
    category?: ReactNode;
}

export function ImportRow({ title, date, detail, amount, checked, disabled, onToggle, category }: ImportRowProps) {
    const day = date.split("-").reverse().join("/");
    return (
        <li className="flex min-h-[58px] flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2">
            <Switch checked={checked} onCheckedChange={onToggle} disabled={disabled} aria-label={`Importar ${title} de ${day}`} />
            <div className="min-w-0 flex-1">
                <p className={`truncate text-sm ${checked ? "text-white" : "text-white/55"}`} title={title}>
                    {title}
                </p>
                <p className="truncate text-xs text-white/45">{detail ? `${day} · ${detail}` : day}</p>
            </div>
            {category ? <div className="order-last w-full pl-12 sm:order-none sm:w-48 sm:pl-0">{category}</div> : null}
            <p className={`w-28 shrink-0 text-right text-sm tabular-nums ${!checked ? "text-white/55" : amount > 0 ? "text-emerald-300" : "text-white"}`}>
                {formatCurrency(amount)}
            </p>
        </li>
    );
}
