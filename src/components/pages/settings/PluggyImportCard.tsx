import { useState } from "react";
import { Landmark } from "lucide-react";
import { addPluggyItems, disconnectPluggy, loadPluggyAccounts, savePluggyConnection } from "../../../supabase/finance/pluggyService";
import type { PluggyAccount } from "../../../lib/pluggyImport";
import { Button } from "../../ui/Button";
import { AddBankForm } from "./pluggy/AddBankForm";
import { PluggyAccountList } from "./pluggy/PluggyAccountList";
import { PluggyConnectForm } from "./PluggyConnectForm";
import { SettingsFeedback, SettingsSection } from "./SettingsSection";

/** Recurso discreto: nada é consultado até o usuário abrir. */
export function PluggyImportCard() {
    const [status, setStatus] = useState<{ connected: boolean; accounts: PluggyAccount[] } | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const run = async (task: () => ReturnType<typeof loadPluggyAccounts>) => {
        setBusy(true);
        setError("");
        try {
            setStatus(await task());
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível acessar o Open Finance agora.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <SettingsSection title="Open Finance" description="Traz transações dos seus bancos pela sua conta grátis da Pluggy. Nada entra sem você conferir. Só para uso pessoal.">
            <div className="space-y-4">
                {!status ? (
                    <Button variant="secondary" size="lg" type="button" onClick={() => void run(loadPluggyAccounts)} disabled={busy}>
                        <Landmark size={16} aria-hidden />
                        {busy ? "Carregando..." : "Abrir"}
                    </Button>
                ) : null}

                <SettingsFeedback feedback={error ? { type: "error", message: error } : null} />

                {status && !status.connected ? <PluggyConnectForm busy={busy} onSubmit={(credentials) => void run(() => savePluggyConnection(credentials))} /> : null}

                {status?.connected ? (
                    <>
                        <PluggyAccountList accounts={status.accounts} />
                        <div className="flex flex-wrap items-start gap-2">
                            <AddBankForm busy={busy} onSubmit={(itemIds) => void run(() => addPluggyItems(itemIds))} />
                            <Button variant="ghost" size="lg" type="button" onClick={() => void run(disconnectPluggy)} disabled={busy}>
                                Desconectar
                            </Button>
                        </div>
                    </>
                ) : null}

                {/* Credenciais salvas que pararam de funcionar precisam poder ser apagadas. */}
                {!status && error ? (
                    <Button variant="secondary" size="lg" type="button" onClick={() => void run(disconnectPluggy)} disabled={busy}>
                        Apagar credenciais salvas
                    </Button>
                ) : null}
            </div>
        </SettingsSection>
    );
}
