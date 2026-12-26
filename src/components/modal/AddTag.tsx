import { useState } from "react";
import { Tag } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { type Tag as FinanceTag, useFinanceActions, useFinanceTags } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { ColorPicker } from "../common/ColorPicker";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { Alert } from "../ui/Alert";
import { ConfirmActionModal } from "./ConfirmActionModal";
import { ModalStructure } from "./ModalStructure";
import { ArchiveActions, NameInput, PreviewItem, REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "./RegistryModal";

interface AddTagProps {
    mode?: "create" | "edit";
    tagId?: string;
    initialTag?: FinanceTag;
}

export function AddTag(props: AddTagProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <TagForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />
        </ModalStructure>
    );
}

function TagForm({ mode = "create", tagId, initialTag, justSaved, onSavedAndContinue }: AddTagProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const { addTag, permanentlyDeleteTag, setTagActive } = useFinanceActions();
    const tags = useFinanceTags();
    const { openModal } = useModal();
    const { submitting, error, run } = useRegistrySubmit(onSavedAndContinue);
    const editing = mode === "edit" ? (initialTag ?? tags.find((item) => item.id === tagId) ?? null) : null;
    const [name, setName] = useState(editing?.name ?? "");
    const [color, setColor] = useState(editing?.color ?? "#64748B");
    const normalizedName = name.trim().slice(0, 50);

    const save = () =>
        addTag({
            id: editing?.id ?? uuidv4(),
            userId: editing?.userId ?? null,
            name: normalizedName,
            color,
            isActive: editing?.isActive ?? true,
            sortOrder: editing?.sortOrder ?? 0,
            createdAt: editing?.createdAt ?? new Date().toISOString(),
        });

    const confirmDelete = () => {
        if (!editing || editing.isActive) return;
        openModal(
            <ConfirmActionModal
                title="Excluir tag em definitivo?"
                description={`A tag "${editing.name}" será removida permanentemente.`}
                consequences={["A tag será retirada das transações relacionadas.", "A tag também será removida das recorrências futuras em que estiver salva."]}
                confirmLabel="Excluir em definitivo"
                onConfirm={() => permanentlyDeleteTag(editing.id)}
            />,
        );
    };

    return (
        <RegistryModal
            title={editing ? "Editando tag" : "Nova tag"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitDisabled={!normalizedName || (mode === "edit" && !editing)}
            onSubmit={() => void run(save)}
            onContinue={mode === "edit" ? undefined : () => void run(save, "continue")}
            footer={editing ? <ArchiveActions active={editing.isActive} disabled={submitting} onToggle={() => void run(() => setTagActive(editing.id, !editing.isActive))} onDelete={confirmDelete} /> : null}
            preview={
                <PreviewItem
                    mark={
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ color, backgroundColor: `${color}26` }}>
                            <Tag size={15} />
                        </span>
                    }
                    title={normalizedName || "Nova tag"}
                    sub="tag"
                />
            }
        >
            {mode === "edit" && !editing ? <Alert tone="warning">Tag não encontrada.</Alert> : null}
            <NameInput label="Nome da tag" value={name} onChange={setName} maxLength={50} />
            <SheetGroup title="Aparência">
                <SheetRow label="Cor">
                    <ColorPicker ariaLabel="Cor da tag" value={color} onChange={setColor} />
                </SheetRow>
            </SheetGroup>
        </RegistryModal>
    );
}
