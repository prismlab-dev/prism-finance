import { useState } from "react";
import { useModal } from "../../../../context/ModalContext";
import { formatCurrency } from "../../../../lib/formatters";
import { getLocalDateFromOffset } from "../../../../lib/localDate";
import { pluggyBankName, type PluggyAccount } from "../../../../lib/pluggyImport";
import { ModalPanel } from "../../../modal/ModalChrome";
import { ModalStructure } from "../../../modal/ModalStructure";
import { DateField } from "../../../transactions/DateField";
import { SHEET_CHIP_CLASS } from "../../../transactions/TransactionSheet";
import { Button } from "../../../ui/Button";
import { CardReview } from "./CardReview";
import { TargetSelect } from "./TargetSelect";
import { usePluggyTargets } from "./usePluggyTargets";
import { WalletReview } from "./WalletReview";

export function PluggyImportModal({ accounts, initialAccountId }: { accounts: PluggyAccount[]; initialAccountId: string }) {
    const { closeModal } = useModal();
    const { targetsOf, targetIdOf, importedOn, remember } = usePluggyTargets();
    // A fatura aberta começa no mês anterior: o cartão olha 45 dias para trás.
    const startOf = (id: string) =>
        importedOn(id) ?? (accounts.find((item) => item.id === id)?.type === "CREDIT" ? getLocalDateFromOffset(-45) : `${getLocalDateFromOffset(0).slice(0, 8)}01`);
    const [accountId, setAccountId] = useState(initialAccountId);
    const [from, setFrom] = useState(() => startOf(initialAccountId));
    const account = accounts.find((item) => item.id === accountId) ?? accounts[0];
    const targets = targetsOf(account);
    const targetId = targetIdOf(account);
    const target = targets.find((item) => item.id === targetId);
    const balance = formatCurrency(account.balance);
    const comma = balance.lastIndexOf(",");

    const header = (
        <div className="space-y-3.5">
            <div role="radiogroup" aria-label="Conta do banco" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[10px] border border-white/[0.08] bg-white/[0.04] p-[3px] text-sm">
                {accounts.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={item.id === account.id}
                        onClick={() => {
                            setAccountId(item.id);
                            setFrom(startOf(item.id));
                        }}
                        className={`rounded-[7px] px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                            item.id === account.id ? "bg-accent/[0.12] text-accent-bright" : "text-white/55 hover:text-white"
                        }`}
                    >
                        {pluggyBankName(item)} · {item.type === "CREDIT" ? "cartão" : "conta"}
                    </button>
                ))}
            </div>
            <p className="font-mono text-[40px] leading-none tracking-[-0.02em] sm:text-[44px]">
                {balance.slice(0, comma)}
                <span className="text-white/30">{balance.slice(comma)}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
                <TargetSelect account={account} targets={targets} value={targetId} onChange={(id) => remember(account.id, { targetId: id })} />
                <DateField chip chipPrefix="Desde" hideLabel label="Importar desde" value={from} onChange={setFrom} triggerClassName={SHEET_CHIP_CLASS} />
                <span className="text-xs text-white/40">{account.type === "CREDIT" ? "Fatura aberta no banco" : "Saldo no banco"}</span>
            </div>
        </div>
    );

    const onImported = (date: string) => remember(account.id, { targetId, importedOn: date });

    return (
        <ModalStructure height="auto" width="1040px">
            <ModalPanel className="max-h-full p-0! sm:flex-row">
                {!target ? (
                    <div className="min-w-0 flex-1 space-y-4 p-5">
                        {header}
                        <p className="text-sm text-white/60">Escolha onde as transações entram. O Prism lembra nas próximas.</p>
                        <Button variant="ghost" onClick={closeModal}>
                            Cancelar
                        </Button>
                    </div>
                ) : "balance" in target ? (
                    <WalletReview
                        key={`${account.id}:${target.id}:${from}`}
                        account={account}
                        wallet={target}
                        others={accounts.filter((item) => item.type === "BANK" && item.id !== account.id).map((item) => ({ id: item.id, walletId: targetIdOf(item) }))}
                        from={from}
                        header={header} onImported={onImported} />
                ) : (
                    <CardReview key={`${account.id}:${target.id}:${from}`} account={account} cardId={target.id} from={from} header={header} onImported={onImported} />
                )}
            </ModalPanel>
        </ModalStructure>
    );
}
