import { FormEvent, useState } from "react";
import { Landmark, Plus } from "lucide-react";
import { extractPluggyItemIds } from "../../../../lib/pluggyImport";
import { IconTextField } from "../../../transactions/IconTextField";
import { Button } from "../../../ui/Button";

export function AddBankForm({ busy, onSubmit }: { busy: boolean; onSubmit: (itemIds: string[]) => void }) {
    const [open, setOpen] = useState(false);
    const [pasted, setPasted] = useState("");
    const itemIds = extractPluggyItemIds(pasted);

    if (!open) {
        return (
            <Button variant="secondary" size="lg" onClick={() => setOpen(true)}>
                <Plus size={16} aria-hidden />
                Adicionar banco
            </Button>
        );
    }

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        onSubmit(itemIds);
        setOpen(false);
        setPasted("");
    };

    return (
        <form onSubmit={handleSubmit} className="flex w-full max-w-md flex-wrap gap-2">
            <div className="min-w-0 flex-1">
                <IconTextField ariaLabel="ID da nova conexão" placeholder="Cole o ID da nova conexão" icon={Landmark} value={pasted} onChange={setPasted} autoComplete="off" disabled={busy} />
            </div>
            <Button variant="primary" size="lg" type="submit" disabled={busy || itemIds.length < 1}>
                Adicionar
            </Button>
        </form>
    );
}
