import { FormEvent, useState } from "react";
import { Fingerprint, KeyRound, Landmark } from "lucide-react";
import { extractPluggyItemIds } from "../../../lib/pluggyImport";
import { IconTextField } from "../../transactions/IconTextField";
import { Button } from "../../ui/Button";

interface PluggyConnectFormProps {
    busy: boolean;
    onSubmit: (credentials: { clientId: string; clientSecret: string; itemIds: string[] }) => void;
}

export function PluggyConnectForm({ busy, onSubmit }: PluggyConnectFormProps) {
    const [clientId, setClientId] = useState("");
    const [clientSecret, setClientSecret] = useState("");
    const [pasted, setPasted] = useState("");
    const itemIds = extractPluggyItemIds(pasted, clientId);

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        onSubmit({ clientId, clientSecret, itemIds });
    };

    return (
        <form onSubmit={handleSubmit} className="max-w-md space-y-3">
            <p className="text-sm text-white/55">
                Conecte seus bancos em{" "}
                <a href="https://passport.pluggy.ai" target="_blank" rel="noreferrer" className="text-accent-bright underline">
                    passport.pluggy.ai
                </a>{" "}
                e crie um acesso em "Acesso via API".
            </p>
            <IconTextField ariaLabel="Client ID" placeholder="Client ID" icon={Fingerprint} value={clientId} onChange={setClientId} autoComplete="off" disabled={busy} />
            <IconTextField ariaLabel="Client Secret" placeholder="Client Secret" icon={KeyRound} type="password" value={clientSecret} onChange={setClientSecret} autoComplete="new-password" disabled={busy} />
            <IconTextField ariaLabel="IDs das conexões" placeholder="Cole os IDs das conexões" icon={Landmark} value={pasted} onChange={setPasted} autoComplete="off" disabled={busy} />
            <p className="text-xs text-white/45">{itemIds.length === 1 ? "1 conexão encontrada" : `${itemIds.length} conexões encontradas`}</p>
            <Button variant="primary" size="lg" type="submit" disabled={busy || !clientId.trim() || !clientSecret.trim() || itemIds.length < 1}>
                {busy ? "Conectando..." : "Conectar"}
            </Button>
        </form>
    );
}
