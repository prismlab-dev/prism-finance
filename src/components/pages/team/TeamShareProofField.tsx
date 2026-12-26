import { Upload, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { IconButton } from "../../ui/IconButton";

const ACCEPTED_PROOF = "image/*,application/pdf";

interface TeamShareProofFieldProps {
    file: File | null;
    sending: boolean;
    onPick: (file: File | undefined) => void;
    onRemove: () => void;
}

/** Área principal do modal: soltar ou escolher a foto/PDF do comprovante. */
export function TeamShareProofField({ file, sending, onPick, onRemove }: TeamShareProofFieldProps) {
    const [dragging, setDragging] = useState(false);
    const previewUrl = useMemo(() => (file?.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

    if (file) {
        return (
            <div className="shrink-0 overflow-hidden rounded-xl border border-white/[0.09] bg-white/[0.04]">
                <div className="flex h-34 items-end justify-center">
                    {previewUrl ? (
                        <img src={previewUrl} alt={`Prévia de ${file.name}`} className="h-29 w-45 rounded-t object-cover object-top" />
                    ) : (
                        <ProofPaper className="h-29 w-45 gap-1.5 rounded-t px-3.5 py-3">
                            <span className="text-[11px] text-[#04211d]">PDF</span>
                        </ProofPaper>
                    )}
                </div>
                {sending ? (
                    <div className="h-0.5 overflow-hidden bg-white/[0.08]">
                        <div className="h-full w-2/5 animate-[proof-upload_1.2s_ease-in-out_infinite] bg-accent motion-reduce:w-full motion-reduce:animate-none" />
                    </div>
                ) : null}
                <div className="flex min-h-12 items-center gap-2 border-t border-white/[0.09] py-1 pl-3 pr-1 text-[13px] sm:pr-2">
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className={`hidden shrink-0 font-mono text-xs text-white/40 sm:inline ${sending ? "pr-1" : ""}`}>{formatFileSize(file.size)}</span>
                    {sending ? null : (
                        <IconButton variant="danger" shape="square" onClick={onRemove} aria-label={`Remover ${file.name}`} className="h-11! w-11! sm:h-8! sm:w-8!">
                            <X size={14} />
                        </IconButton>
                    )}
                </div>
            </div>
        );
    }

    return (
        <label
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); if (!sending) onPick(event.dataTransfer.files[0]); }}
            className={`flex shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-7 text-center transition-colors focus-within:ring-2 focus-within:ring-white/30 ${dragging ? "border-white/45 bg-white/[0.06]" : "border-white/20 bg-white/[0.025] hover:border-white/[0.34] hover:bg-white/[0.045]"} ${sending ? "pointer-events-none opacity-45" : ""}`}
        >
            <span className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.07]">
                <Upload size={20} />
            </span>
            <span className="text-sm font-medium">Anexar comprovante</span>
            <span className="text-xs text-white/40">Solte aqui ou escolha uma foto ou PDF de até 10 MB</span>
            <input type="file" accept={ACCEPTED_PROOF} className="sr-only" disabled={sending} onChange={(event) => { onPick(event.target.files?.[0]); event.target.value = ""; }} />
        </label>
    );
}

/** Folha clara que representa o documento quando não há imagem para mostrar. */
export function ProofPaper({ children, className }: { children?: React.ReactNode; className: string }) {
    return (
        <span aria-hidden="true" className={`flex shrink-0 flex-col bg-[#eeeade] ${className}`}>
            {children}
            <span className="h-[3px] rounded-full bg-black/15" />
            <span className="h-[3px] rounded-full bg-black/15" />
            <span className="h-[3px] rounded-full bg-black/15" />
        </span>
    );
}

function formatFileSize(bytes: number) {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}
