import { type ChangeEvent, useRef, useState } from "react";
import { normalizeHttpImageUrl, optimizeImageFile } from "../../lib/imageUpload";
import { SheetRow } from "../transactions/TransactionSheet";
import { Button } from "../ui/Button";

interface ImageRowProps {
    label: string;
    /** Imagem personalizada atual (URL ou data URL). */
    image: string | null;
    emptyText: string;
    onChange: (image: string | null) => void;
    /** Avisa enquanto o arquivo é processado, para segurar o Salvar. */
    onBusyChange: (busy: boolean) => void;
    disabled?: boolean;
}

/** Linha de ícone/foto: enviar arquivo, colar URL ou voltar ao padrão. */
export function ImageRow({ label, image, emptyText, onChange, onBusyChange, disabled = false }: ImageRowProps) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [urlMode, setUrlMode] = useState(false);
    const [url, setUrl] = useState("");
    const [error, setError] = useState("");
    const [processing, setProcessing] = useState(false);

    const setBusy = (busy: boolean) => {
        setProcessing(busy);
        onBusyChange(busy);
    };

    const upload = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setError("");
        setBusy(true);
        try {
            onChange(await optimizeImageFile(file));
            setUrlMode(false);
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Falha ao processar imagem.");
        } finally {
            setBusy(false);
        }
    };

    const applyUrl = () => {
        const normalized = normalizeHttpImageUrl(url);
        if (!normalized) {
            setError("A URL começa com http:// ou https://");
            return;
        }
        setError("");
        onChange(normalized);
        setUrlMode(false);
        setUrl("");
    };

    const locked = disabled || processing;

    return (
        <SheetRow label={label}>
            <div className="flex min-h-12 flex-wrap items-center gap-1.5 py-1.5">
                {urlMode ? (
                    <input
                        aria-label="URL da imagem"
                        autoFocus
                        value={url}
                        onChange={(event) => setUrl(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key !== "Enter") return;
                            event.preventDefault();
                            applyUrl();
                        }}
                        placeholder="https://..."
                        className="field-embedded-input min-w-32 flex-1 border-0 bg-transparent p-0 text-sm text-white outline-none placeholder:text-white/35"
                    />
                ) : (
                    <span className={`min-w-0 flex-1 truncate text-sm ${image ? "text-white" : "text-white/40"}`}>{processing ? "Enviando imagem..." : image ? "Imagem personalizada" : emptyText}</span>
                )}
                {urlMode ? (
                    <>
                        <Button variant="secondary" size="sm" onClick={applyUrl} disabled={!url.trim()}>Usar</Button>
                        <Button variant="ghost" size="sm" onClick={() => { setUrlMode(false); setError(""); }}>Voltar</Button>
                    </>
                ) : (
                    <>
                        <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()} disabled={locked}>Enviar</Button>
                        <Button variant="ghost" size="sm" onClick={() => setUrlMode(true)} disabled={locked}>Colar URL</Button>
                        {image ? <Button variant="ghost" size="sm" onClick={() => onChange(null)} disabled={locked}>Remover</Button> : null}
                    </>
                )}
                <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="sr-only" tabIndex={-1} aria-label={`Enviar ${label.toLowerCase()}`} disabled={locked} />
                {error ? <p className="w-full text-xs text-red-300">{error}</p> : null}
            </div>
        </SheetRow>
    );
}
