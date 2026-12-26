import type { TransactionStatus, Wallet } from "../../context/FinanceContext";
import { WalletImpact } from "./TransactionSummaryPanel";
import { isTeamEndpoint, TEAM_ENDPOINT } from "./teamTransfer";

interface TransferImpactProps {
    wallets: Wallet[];
    sourceId: string;
    destinationId: string | null;
    amount: number;
    status: TransactionStatus;
    isEditing: boolean;
    /** Gravada, faltando só os detalhes: o saldo já conta a transferência. */
    saved: boolean;
}

/** "Como vai ficar" da transferência: o saldo das pontas que são carteira. */
export function TransferImpact({ wallets, sourceId, destinationId, amount, status, isEditing, saved }: TransferImpactProps) {
    const fromTeam = sourceId === TEAM_ENDPOINT;
    const pending = !fromTeam && status === "pending";
    // Na edição (ou já gravada) o saldo atual já conta a transferência paga.
    const delta = isEditing || saved || pending ? 0 : amount;
    const note = pending ? "pendente: o saldo muda quando for pago" : saved ? "transferência já salva" : isEditing ? "saldo atual, já com esta transferência" : undefined;
    const withMember = !fromTeam && (isTeamEndpoint(sourceId) || isTeamEndpoint(destinationId));

    return (
        <>
            <WalletImpact wallet={wallets.find((wallet) => wallet.id === sourceId)} delta={-delta} note={note} />
            <WalletImpact wallet={wallets.find((wallet) => wallet.id === destinationId)} delta={delta} note={note} />
            {destinationId ? null : (
                <p className="rounded-xl border border-dashed border-white/[0.12] p-3 text-xs leading-5 text-white/55">
                    {fromTeam ? "Escolha a carteira em que o dinheiro entrou." : "Escolha para onde o dinheiro vai para ver o saldo depois."}
                </p>
            )}
            {fromTeam ? <p className="text-xs leading-5 text-white/55">No próximo passo você divide este valor com a equipe.</p> : null}
            {withMember ? <p className="text-xs leading-5 text-white/55">{pending ? "Pendente: nenhuma parte em aberto é quitada agora." : "Quita as partes em aberto que o valor cobrir."}</p> : null}
        </>
    );
}
