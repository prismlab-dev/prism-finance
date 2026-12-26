import { LoaderCircle, Plus, X } from "lucide-react";
import { SheetRow } from "./TransactionSheet";
import type { TransactionDetailsController } from "./useTransactionDetails";

const MAX_ATTACHMENTS = 5;

/** Anotação e anexos como linhas do grupo "Mais" do modal de transação. */
export function TransactionDetailsRows({ details, disabled = false, hideAnnotation = false, filesStatus }: { details: TransactionDetailsController; disabled?: boolean; hideAnnotation?: boolean; filesStatus?: { label: string; error?: boolean } }) {
    const controlsDisabled = disabled || details.loading || details.disabled;
    const count = details.attachments.length + details.stagedFiles.length;
    const full = count >= MAX_ATTACHMENTS;

    return (
        <>
            {hideAnnotation ? null : <SheetRow label="Anotação">
                <textarea
                    aria-label="Anotação"
                    rows={1}
                    value={details.annotation}
                    onChange={(event) => details.setAnnotation(event.target.value)}
                    disabled={controlsDisabled}
                    maxLength={2000}
                    placeholder="Adicionar anotação"
                    className="field-sizing-content block max-h-40 min-h-12 w-full resize-none bg-transparent py-3.5 text-sm leading-5 text-white outline-none placeholder:text-white/40 disabled:cursor-not-allowed"
                />
            </SheetRow>}
            <SheetRow
                label="Anexos"
                invalid={filesStatus?.error}
                meta={
                    filesStatus ? <span className={filesStatus.error ? "font-sans text-red-300" : undefined}>{filesStatus.label}</span> : <label className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-white/55 transition-colors hover:bg-white/[0.06] hover:text-white ${controlsDisabled || full ? "pointer-events-none opacity-40" : "cursor-pointer"}`} title={full ? `Máximo de ${MAX_ATTACHMENTS} arquivos` : "Adicionar arquivo (até 10 MB)"}>
                        <Plus size={15} />
                        <input
                            type="file"
                            multiple
                            aria-label="Adicionar anexo"
                            className="sr-only"
                            disabled={controlsDisabled || full}
                            onChange={(event) => {
                                details.addFiles(Array.from(event.target.files ?? []));
                                event.target.value = "";
                            }}
                        />
                    </label>
                }
            >
                <div className="flex min-h-12 flex-wrap items-center gap-1.5 py-2 text-sm">
                    {details.loading ? <LoaderCircle size={15} className="animate-spin text-white/40" /> : null}
                    {!details.loading && count === 0 ? <span className="text-white/40">Nenhum arquivo</span> : null}
                    {details.attachments.map((attachment) => (
                        <span key={attachment.id} className="inline-flex max-w-full items-center gap-1 rounded-md bg-white/[0.05] pl-2 text-xs">
                            <button type="button" className="truncate py-1 text-white/85 hover:underline" onClick={() => void details.downloadAttachment(attachment)} disabled={controlsDisabled} title={`Baixar ${attachment.fileName}`}>
                                {attachment.fileName}
                            </button>
                            <button type="button" className="p-1 text-white/40 hover:text-red-200" onClick={() => details.removeAttachment(attachment)} disabled={controlsDisabled} aria-label={`Remover ${attachment.fileName}`}>
                                <X size={12} />
                            </button>
                        </span>
                    ))}
                    {details.stagedFiles.map((file, index) => (
                        <span key={`${file.name}-${file.lastModified}-${index}`} className="inline-flex max-w-full items-center gap-1 rounded-md border border-dashed border-accent/30 pl-2 text-xs" title="Sobe ao salvar">
                            <span className="truncate py-1 text-white/85">{file.name}</span>
                            <button type="button" className="p-1 text-white/40 hover:text-red-200" onClick={() => details.removeStagedFile(file)} disabled={controlsDisabled} aria-label={`Remover ${file.name}`}>
                                <X size={12} />
                            </button>
                        </span>
                    ))}
                </div>
            </SheetRow>
            {details.disabled || details.error ? (
                <p className={`px-3.5 py-2.5 text-xs ${details.error ? "text-red-200/80" : "text-amber-100/60"}`}>
                    {details.error || "Anexos e anotação ficam disponíveis para usuários conectados."}
                    {details.loadFailed ? <button type="button" className="ml-2 underline" onClick={details.retryLoad}>Tentar novamente</button> : null}
                </p>
            ) : null}
        </>
    );
}
