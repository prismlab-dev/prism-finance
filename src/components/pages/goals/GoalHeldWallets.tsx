import { useFinanceWallets, type GoalWalletBalance } from "../../../context/FinanceContext";
import { formatCurrency } from "../planning/planningTimelineUtils";

interface GoalHeldWalletsProps {
    held: GoalWalletBalance[];
    value: string;
    onChange: (walletId: string) => void;
    disabled?: boolean;
}

/** Escolha da carteira de onde tirar: rádios nativos (setas navegam, Enter salva) com a linha inteira clicável. */
export function GoalHeldWallets({ held, value, onChange, disabled = false }: GoalHeldWalletsProps) {
    const wallets = useFinanceWallets();
    return (
        <>
            {held.map((item) => {
                const wallet = wallets.find((entry) => entry.id === item.walletId);
                const selected = item.walletId === value;
                return (
                    <label key={item.walletId} className={`flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm transition-colors first:rounded-t-xl last:rounded-b-xl has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-accent/40 ${selected ? "bg-accent/[0.08]" : "hover:bg-white/[0.03]"}`}>
                        <input type="radio" name="goal-held-wallet" className="sr-only" checked={selected} onChange={() => onChange(item.walletId)} disabled={disabled} />
                        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${selected ? "bg-accent" : "border border-white/30"}`} />
                        <span className="min-w-0 flex-1 truncate text-white">{wallet?.name ?? "Carteira excluída"}</span>
                        <span className="shrink-0 text-right tabular-nums">
                            <span className="block text-white">{formatCurrency(item.balance)}</span>
                            {item.deducted > 0 ? <span className="block text-xs text-amber-200/80">{formatCurrency(item.deducted)} descontado</span> : null}
                        </span>
                    </label>
                );
            })}
        </>
    );
}
