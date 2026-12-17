import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, FileUp, TextCursorInput } from "lucide-react";
import { SettingsFeedback, SettingsSection } from "./SettingsSection";
import { StatementImportHistory } from "./statementImport/StatementImportHistory";
import { StatementImportReview } from "./statementImport/StatementImportReview";
import { useStatementImport } from "./statementImport/useStatementImport";
import { IconTextField } from "../../transactions/IconTextField";
import { SingleSelectCombobox } from "../../transactions/SingleSelectCombobox";
import { useFinance } from "../../../context/FinanceContext";
import type { StatementReview } from "../../../context/finance/statementImport/reviewStatementImport";
import { parseBankStatementCsv, toStatementImportRows } from "../../../lib/bankStatementCsvImport";
import { buildFinanceBackupFile, downloadFinanceBackupFile } from "../../../lib/financeBackup";
import { Button } from "../../ui/Button";

const CSV_IMPORT_CONFIRMATION_TEXT = "IMPORTAR CSV";

function getDefaultWalletId(walletIds: Set<string>, favoriteWalletId: string): string {
    if (favoriteWalletId && walletIds.has(favoriteWalletId)) {
        return favoriteWalletId;
    }

    return walletIds.values().next().value ?? "";
}

function ImportPreviewStats({ review, skippedCount }: { review: StatementReview; skippedCount: number }) {
    const items = [
        { label: "Vão entrar", value: review.importCount },
        { label: "Já importadas", value: review.byStatus.imported.length },
        { label: "Ficam de fora", value: review.leftOutCount },
        { label: "Com erro no arquivo", value: skippedCount },
    ];

    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            {items.map((item) => (
                <div key={item.label} className="min-w-0">
                    <dt className="text-xs text-white/40">{item.label}</dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-white">{item.value}</dd>
                </div>
            ))}
        </dl>
    );
}

function SkippedRows({ skippedRows }: { skippedRows: string[] }) {
    if (skippedRows.length < 1) return null;
    return (
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white/60">
            <p className="font-medium text-white/80">Linhas com erro, que não serão importadas</p>
            <ul className="mt-2 space-y-1">
                {skippedRows.slice(0, 5).map((message) => (
                    <li key={message}>{message}</li>
                ))}
            </ul>
            {skippedRows.length > 5 ? <p className="mt-2">E mais {skippedRows.length - 5}.</p> : null}
        </div>
    );
}

export function CsvTransactionImportCard() {
    const { user, profile, finance, favoriteWalletId, wallets, loading } = useFinance();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const availableWallets = useMemo(() => wallets.filter((wallet) => wallet.isActive), [wallets]);
    const walletOptions = useMemo(() => availableWallets.map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name })), [availableWallets]);
    const availableWalletIds = useMemo(() => new Set(availableWallets.map((wallet) => wallet.id)), [availableWallets]);
    const [selectedWalletId, setSelectedWalletId] = useState(() => getDefaultWalletId(availableWalletIds, favoriteWalletId));
    const [confirmation, setConfirmation] = useState("");
    const [importCount, setImportCount] = useState(0);
    const { file, review, chosenRows, isBusy, feedback, setFeedback, check, chooseRows, confirm, reset } = useStatementImport();
    const isConfirmed = confirmation.trim().toUpperCase() === CSV_IMPORT_CONFIRMATION_TEXT;
    const canImport = Boolean(user && finance && review && review.importCount > 0) && isConfirmed && !loading && !isBusy;

    useEffect(() => {
        if (selectedWalletId && availableWalletIds.has(selectedWalletId)) {
            return;
        }

        setSelectedWalletId(getDefaultWalletId(availableWalletIds, favoriteWalletId));
        // A conferência vale para uma carteira só; sem ela, o arquivo precisa ser escolhido de novo.
        reset();
    }, [availableWalletIds, favoriteWalletId, reset, selectedWalletId]);

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const selectedFile = event.target.files?.[0];
        if (!selectedFile) {
            return;
        }

        setConfirmation("");
        try {
            const parsed = parseBankStatementCsv(await selectedFile.text());
            if (parsed.transactions.length < 1) {
                reset({ type: "error", message: "Nenhuma transação válida foi encontrada nesse CSV." });
                return;
            }
            await check({ name: selectedFile.name, rows: toStatementImportRows(parsed.transactions), skippedRows: parsed.skippedRows }, selectedWalletId);
        } catch (error) {
            reset({ type: "error", message: error instanceof Error ? error.message : "Não foi possível ler esse CSV." });
        } finally {
            event.target.value = "";
        }
    };

    const handleWalletChange = (walletId: string) => {
        setSelectedWalletId(walletId);
        if (file) void check(file, walletId);
    };

    const handleConfirmImport = async () => {
        if (!user || !finance || !canImport) {
            return;
        }

        try {
            downloadFinanceBackupFile(buildFinanceBackupFile({
                uid: user.uid,
                email: user.email ?? null,
                displayName: profile?.displayName ?? user.displayName ?? null,
                favoriteWalletId,
                finance,
            }), "prism-backup-pre-import-csv");
        } catch (error) {
            console.error("Failed to export the pre-import backup:", error);
            setFeedback({ type: "error", message: "Não foi possível baixar o backup de segurança. Nada foi importado." });
            return;
        }

        const hasImported = await confirm();
        setConfirmation("");
        if (hasImported) setImportCount((count) => count + 1);
    };

    return (
        <SettingsSection title="Importar extrato" description="Adiciona transações de um extrato CSV com data, título, descrição, entrada e saída. O que já foi importado não entra de novo, e dá para desfazer.">
            <div className="space-y-4">
                <input ref={fileInputRef} type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
                <Button variant="secondary" size="lg" type="button" onClick={() => fileInputRef.current?.click()} disabled={!finance || loading || isBusy || availableWallets.length < 1}>
                    <FileSpreadsheet size={16} aria-hidden />
                    Escolher arquivo CSV
                </Button>
                {availableWallets.length < 1 ? <p className="text-sm text-white/45">Crie uma carteira antes de importar um extrato.</p> : null}

                <SettingsFeedback feedback={feedback} />

                {file ? (
                    <div className="max-w-2xl space-y-5 rounded-2xl border border-white/[0.08] bg-surface p-4">
                        <div className="max-w-sm">
                            <SingleSelectCombobox
                                label="Carteira de destino"
                                value={selectedWalletId}
                                placeholder="Carteira de destino"
                                emptyMessage="Nenhuma carteira ativa."
                                options={walletOptions}
                                onChange={handleWalletChange}
                                disabled={isBusy}
                                renderOptionContent={(option) => <span className="truncate text-sm text-white">{option.label}</span>}
                            />
                        </div>

                        {review ? (
                            <>
                                <ImportPreviewStats review={review} skippedCount={file.skippedRows.length} />
                                <StatementImportReview review={review} chosenRows={chosenRows} disabled={isBusy} onChoose={chooseRows} />
                                <SkippedRows skippedRows={file.skippedRows} />
                            </>
                        ) : isBusy ? (
                            <p role="status" className="text-sm text-white/60">Conferindo o que já está na carteira...</p>
                        ) : (
                            <Button type="button" onClick={() => void check(file, selectedWalletId)}>Conferir de novo</Button>
                        )}

                        {review && review.importCount > 0 ? (
                            <div className="max-w-sm">
                                <IconTextField
                                    ariaLabel={`Digite ${CSV_IMPORT_CONFIRMATION_TEXT} para confirmar`}
                                    icon={TextCursorInput}
                                    value={confirmation}
                                    onChange={setConfirmation}
                                    placeholder={`Digite ${CSV_IMPORT_CONFIRMATION_TEXT}`}
                                    disabled={isBusy}
                                />
                            </div>
                        ) : review ? (
                            <p className="text-sm text-white/70">Nada novo para importar neste arquivo.</p>
                        ) : null}

                        <div className="flex flex-wrap gap-2">
                            {review && review.importCount > 0 ? (
                                <Button variant="success" size="lg" type="button" onClick={() => void handleConfirmImport()} disabled={!canImport}>
                                    <FileUp size={16} aria-hidden />
                                    {isBusy ? "Importando..." : review.importCount === 1 ? "Importar 1 transação" : `Importar ${review.importCount} transações`}
                                </Button>
                            ) : null}
                            <Button variant="secondary" size="lg" type="button" onClick={() => reset()} disabled={isBusy && Boolean(review)}>
                                Cancelar
                            </Button>
                        </div>
                    </div>
                ) : null}

                <StatementImportHistory reloadKey={importCount} />
            </div>
        </SettingsSection>
    );
}
