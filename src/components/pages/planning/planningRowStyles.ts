import type { ItemIconTone } from "./planningTimelineTypes";

const ACTIVE_ICON_CLASS_NAMES: Record<ItemIconTone, string> = {
    income: "bg-emerald-500/12 text-emerald-200",
    expense: "bg-red-500/12 text-red-200",
    wishlist: "bg-pink-500/12 text-pink-200",
    neutral: "bg-white/[0.06] text-white/70",
    simulation: "bg-accent/[0.14] text-accent-bright",
};

const ACTIVE_AMOUNT_CLASS_NAMES: Record<ItemIconTone, string> = {
    income: "text-emerald-200",
    expense: "text-red-200",
    wishlist: "text-pink-200",
    neutral: "text-white/78",
    simulation: "text-accent-bright",
};

export const PLANNING_ROW_BASE_CLASS_NAME =
    "flex w-full items-center justify-between gap-2.5 rounded-md px-2 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-white/30";

export function getPlanningRowStateClassName(active: boolean): string {
    return active ? "text-white/90" : "text-white/40";
}

export function getPlanningRowHoverClassName(active: boolean): string {
    return active ? "hover:bg-white/[0.05]" : "hover:bg-white/[0.03] hover:text-white/60";
}

/** Indicador de inclusão no saldo: anel vazio quando ignorado. */
export function getPlanningRowMarkerClassName(active: boolean): string {
    return active ? "border-transparent bg-white" : "border-white/25 bg-transparent";
}

export function getPlanningRowIconClassName(iconTone: ItemIconTone, active: boolean): string {
    if (!active) {
        return "bg-white/[0.04] text-white/35";
    }

    return ACTIVE_ICON_CLASS_NAMES[iconTone];
}

export function getPlanningRowAmountClassName(iconTone: ItemIconTone, active: boolean, overrideClassName?: string): string {
    if (!active) {
        return "text-white/30 line-through decoration-white/25";
    }

    return overrideClassName ?? ACTIVE_AMOUNT_CLASS_NAMES[iconTone];
}
