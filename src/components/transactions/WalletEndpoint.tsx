import { CircleSlash } from "lucide-react";
import { NO_WALLET_ID, NO_WALLET_NAME, type Wallet } from "../../context/FinanceContext";
import { WalletAvatar } from "../common/WalletAvatar";
import type { ComboboxOptionBase } from "./SingleSelectCombobox";

const AVATAR_CLASS = "h-7 w-7 rounded-md border border-white/[0.12]";

/** Marca da ponta que não é carteira do app. */
export function NoWalletAvatar({ className = AVATAR_CLASS, iconSize = 14 }: { className?: string; iconSize?: number }) {
    return (
        <span className={`inline-flex shrink-0 items-center justify-center bg-white/[0.03] text-white/55 ${className}`}>
            <CircleSlash size={iconSize} aria-hidden="true" />
        </span>
    );
}

export interface WalletEndpointOption extends ComboboxOptionBase {
    /** Ausente em "Nenhuma carteira". */
    wallet?: Wallet;
}

export const NO_WALLET_OPTION: WalletEndpointOption = { id: NO_WALLET_ID, label: NO_WALLET_NAME, searchText: `${NO_WALLET_NAME} fora externa inexistente` };

export const toWalletEndpoint = (wallet: Wallet): WalletEndpointOption => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet });

export function WalletEndpointContent({ option }: { option: WalletEndpointOption }) {
    return (
        <span className="flex min-w-0 items-center gap-2">
            {option.wallet ? <WalletAvatar wallet={option.wallet} className={AVATAR_CLASS} iconSize={14} iconStrokeWidth={1.7} /> : <NoWalletAvatar />}
            <span className="truncate">{option.label}</span>
        </span>
    );
}
