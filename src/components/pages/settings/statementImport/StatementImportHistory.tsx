import { useEffect, useState } from "react";
import { Undo2 } from "lucide-react";
import { useFinanceActions, useFinanceWallets } from "../../../../context/FinanceContext";
import { describeStatementImportError } from "../../../../context/finance/statementImport/errors";
import type { StatementImportBatch } from "../../../../context/finance/statementImport/types";
import { Badge } from "../../../ui/Badge";
import { Button } from "../../../ui/Button";
import { SettingsFeedback } from "../SettingsSection";
import type { StatementImportFeedback } from "./useStatementImport";

function countTransactions(count: number): string {
    return `${count} ${count === 1 ? "transação" : "transações"}`;
}

function formatMoment(value: string): string {
    return new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function describeUndo({ removed, kept }: { removed: number; kept: number }): string {
    const keptText = kept > 0 ? ` ${countTransactions(kept)} que você editou ${kept === 1 ? "continua" : "continuam"} na carteira.` : "";
    return `Importação desfeita: ${countTransactions(removed)} ${removed === 1 ? "apagada" : "apagadas"}.${keptText}`;
}

/** Importações recentes com desfazer. `reloadKey` muda quando uma importação nova é gravada. */
export function StatementImportHistory({ reloadKey }: { reloadKey: number }) {
    const { listStatementImports, undoStatementImport } = useFinanceActions();
    const wallets = useFinanceWallets();
    const [batches, setBatches] = useState<StatementImportBatch[]>([]);
    const [undoCount, setUndoCount] = useState(0);
    const [confirmingId, setConfirmingId] = useState<string | null>(null);
    const [isUndoing, setIsUndoing] = useState(false);
    const [feedback, setFeedback] = useState<StatementImportFeedback>(null);

    useEffect(() => {
        let cancelled = false;
        listStatementImports()
            .then((loaded) => {
                if (!cancelled) setBatches(loaded);
            })
            .catch((error) => {
                if (!cancelled) setFeedback({ type: "error", message: describeStatementImportError(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [listStatementImports, reloadKey, undoCount]);

    const handleUndo = async (batchId: string) => {
        setIsUndoing(true);
        setFeedback(null);
        try {
            setFeedback({ type: "success", message: describeUndo(await undoStatementImport(batchId)) });
        } catch (error) {
            setFeedback({ type: "error", message: describeStatementImportError(error) });
        } finally {
            setIsUndoing(false);
            setConfirmingId(null);
            setUndoCount((count) => count + 1);
        }
    };

    if (batches.length < 1 && !feedback) return null;

    return (
        <section aria-label="Importações recentes" className="max-w-2xl space-y-3">
            <h4 className="text-sm font-medium text-white">Importações recentes</h4>
            <SettingsFeedback feedback={feedback} />
            {batches.length > 0 ? (
                <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-surface">
                    {batches.map((batch) => (
                        <li key={batch.id} className="space-y-3 px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="min-w-0 flex-1">
                                    <p className="break-words text-sm font-medium text-white">{batch.fileName ?? "Extrato"}</p>
                                    <p className="mt-0.5 text-xs text-white/45">
                                        {formatMoment(batch.createdAt)} · {wallets.find((wallet) => wallet.id === batch.walletId)?.name ?? "Carteira"} · {countTransactions(batch.importedCount)}
                                        {batch.undone && batch.undone.kept > 0 ? ` · ${countTransactions(batch.undone.kept)} com edição sua ${batch.undone.kept === 1 ? "foi mantida" : "foram mantidas"}` : null}
                                    </p>
                                </div>
                                {batch.undone ? (
                                    <Badge tone="soft" size="sm">Desfeita</Badge>
                                ) : confirmingId === batch.id ? null : (
                                    <Button disabled={isUndoing} onClick={() => setConfirmingId(batch.id)}>
                                        <Undo2 size={15} aria-hidden />
                                        Desfazer
                                    </Button>
                                )}
                            </div>
                            {confirmingId === batch.id ? (
                                <div className="space-y-3">
                                    <p className="text-sm text-white/70">Apaga o que esta importação criou. O que você editou depois continua na carteira, e o arquivo pode ser importado de novo.</p>
                                    <div className="flex flex-wrap gap-2">
                                        <Button variant="danger" disabled={isUndoing} onClick={() => void handleUndo(batch.id)}>
                                            {isUndoing ? "Desfazendo..." : "Desfazer importação"}
                                        </Button>
                                        <Button disabled={isUndoing} onClick={() => setConfirmingId(null)}>Cancelar</Button>
                                    </div>
                                </div>
                            ) : null}
                        </li>
                    ))}
                </ul>
            ) : null}
        </section>
    );
}
