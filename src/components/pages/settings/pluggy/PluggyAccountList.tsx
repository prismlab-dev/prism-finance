import { useModal } from "../../../../context/ModalContext";
import { contentColorOn } from "../../../../lib/colorContrast";
import { formatCurrency } from "../../../../lib/formatters";
import { pluggyBankName, type PluggyAccount } from "../../../../lib/pluggyImport";
import { Button } from "../../../ui/Button";
import { PluggyImportModal } from "./PluggyImportModal";
import { TargetSelect } from "./TargetSelect";
import { usePluggyTargets } from "./usePluggyTargets";

export function PluggyAccountList({ accounts }: { accounts: PluggyAccount[] }) {
    const { openModal } = useModal();
    const { targetsOf, targetIdOf, importedOn, remember } = usePluggyTargets();

    if (accounts.length < 1) return <p className="text-sm text-white/45">Nenhuma conta encontrada nessas conexões.</p>;

    return (
        <ul className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-white/[0.02]">
            {accounts.map((account) => {
                const target = targetsOf(account).find((item) => item.id === targetIdOf(account));
                const matches = target && "balance" in target && Math.abs(account.balance - target.balance) < 0.005;
                const date = importedOn(account.id)?.split("-").reverse().join("/");
                return (
                    <li key={account.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 px-4 py-3">
                        <span
                            aria-hidden="true"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-[13px] font-semibold"
                            style={target ? { backgroundColor: target.color, color: contentColorOn(target.color) } : undefined}
                        >
                            {pluggyBankName(account).slice(0, 2)}
                        </span>
                        <div className="min-w-40 flex-1">
                            <p className="text-sm text-white">
                                {pluggyBankName(account)} · {account.type === "CREDIT" ? "cartão" : "conta"}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/45">
                                <span>Entra {account.type === "CREDIT" ? "no" : "em"}</span>
                                <TargetSelect account={account} targets={targetsOf(account)} value={targetIdOf(account)} onChange={(targetId) => remember(account.id, { targetId })} />
                                {date ? <span>importado em {date}</span> : null}
                                {matches ? <span className="text-emerald-300">saldo bate, nada a importar</span> : null}
                            </div>
                        </div>
                        <p className="text-sm tabular-nums text-white">{formatCurrency(account.balance)}</p>
                        <Button variant={matches ? "secondary" : "primary"} onClick={() => openModal(<PluggyImportModal accounts={accounts} initialAccountId={account.id} />)}>
                            Importar
                        </Button>
                    </li>
                );
            })}
        </ul>
    );
}
