import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { type Beneficiary, useFinanceActions, useFinanceBeneficiaries } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { BeneficiaryAvatar } from "../common/BeneficiaryAvatar";
import { ColorPicker } from "../common/ColorPicker";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { Alert } from "../ui/Alert";
import { SegmentedControl } from "../ui/SegmentedControl";
import { ConfirmActionModal } from "./ConfirmActionModal";
import { ImageRow } from "./ImageRow";
import { ModalStructure } from "./ModalStructure";
import { ArchiveActions, NameInput, PreviewItem, REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "./RegistryModal";

const BENEFICIARY_TYPES: { value: Beneficiary["type"]; label: string }[] = [
    { value: "person", label: "Pessoa" },
    { value: "pet", label: "Pet" },
    { value: "other", label: "Outro" },
];

// Tipo legado: só aparece ao editar um cadastro que já o usa.
const LEGACY_TYPE: { value: Beneficiary["type"]; label: string } = { value: "cost_center", label: "Centro de custo" };

interface AddBeneficiaryProps {
    mode?: "create" | "edit";
    beneficiaryId?: string;
    initialBeneficiary?: Beneficiary;
}

export function AddBeneficiary(props: AddBeneficiaryProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <BeneficiaryForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />
        </ModalStructure>
    );
}

function BeneficiaryForm({ mode = "create", beneficiaryId, initialBeneficiary, justSaved, onSavedAndContinue }: AddBeneficiaryProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const beneficiaries = useFinanceBeneficiaries();
    const { addBeneficiary, permanentlyDeleteBeneficiary, setBeneficiaryActive } = useFinanceActions();
    const { openModal } = useModal();
    const { submitting, error, run } = useRegistrySubmit(onSavedAndContinue);
    const editing = mode === "edit" ? (initialBeneficiary ?? beneficiaries.find((item) => item.id === beneficiaryId) ?? null) : null;

    const [name, setName] = useState(editing?.name ?? "");
    const [type, setType] = useState<Beneficiary["type"]>(editing?.type ?? "person");
    const [color, setColor] = useState(editing?.avatarColor ?? "#4B5563");
    const [image, setImage] = useState(editing?.avatarImage ?? null);
    const [uploading, setUploading] = useState(false);

    const normalizedName = name.trim();
    const isFamilyShared = editing?.source === "family_shared";
    const isSelfProfile = editing?.isSelfProfile === true;
    const isReadOnly = isFamilyShared || isSelfProfile;
    const types = type === "cost_center" ? [...BENEFICIARY_TYPES, LEGACY_TYPE] : BENEFICIARY_TYPES;

    const save = () =>
        addBeneficiary({
            id: editing?.id ?? uuidv4(),
            userId: editing?.userId ?? null,
            familyId: editing?.familyId ?? null,
            source: editing?.source ?? "personal",
            isSelfProfile: editing?.isSelfProfile ?? false,
            name: normalizedName,
            type,
            avatarColor: color,
            avatarImage: image,
            isActive: editing?.isActive ?? true,
            sortOrder: editing?.sortOrder ?? 0,
            createdAt: editing?.createdAt ?? new Date().toISOString(),
        });

    const confirmDelete = () => {
        if (!editing || editing.isActive || isReadOnly) return;
        openModal(
            <ConfirmActionModal
                title="Excluir beneficiário em definitivo?"
                description={`O beneficiário "${editing.name}" será removido permanentemente.`}
                consequences={["O beneficiário será removido do cadastro em definitivo.", "As transações relacionadas passarão automaticamente para o beneficiário do usuário."]}
                confirmLabel="Excluir em definitivo"
                onConfirm={() => permanentlyDeleteBeneficiary(editing.id)}
            />,
        );
    };

    return (
        <RegistryModal
            title={editing ? "Editando beneficiário" : "Novo beneficiário"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitLabel={isFamilyShared ? "Somente leitura" : isSelfProfile ? "Salvar cor" : "Salvar"}
            submitDisabled={!normalizedName || uploading || isFamilyShared || (mode === "edit" && !editing)}
            onSubmit={() => void run(save)}
            onContinue={mode === "edit" ? undefined : () => void run(save, "continue")}
            footer={editing && !isReadOnly ? <ArchiveActions active={editing.isActive} disabled={submitting} onToggle={() => void run(() => setBeneficiaryActive(editing.id, !editing.isActive))} onDelete={confirmDelete} /> : null}
            preview={
                <PreviewItem
                    mark={<BeneficiaryAvatar beneficiary={{ name: normalizedName || "Beneficiário", avatarImage: image, avatarColor: color }} className="h-8 w-8 shrink-0 rounded-full border border-white/10" />}
                    title={normalizedName || "Novo beneficiário"}
                    sub={types.find((item) => item.value === type)?.label.toLowerCase() ?? ""}
                />
            }
        >
            {mode === "edit" && !editing ? <Alert tone="warning">Beneficiário não encontrado.</Alert> : null}
            {isFamilyShared ? <Alert tone="info">Este beneficiário vem da família e acompanha o perfil compartilhado daquele membro.</Alert> : null}
            {isSelfProfile ? <Alert tone="info">Este beneficiário acompanha o nome e a foto do seu perfil. Você ainda pode ajustar a cor.</Alert> : null}
            <SegmentedControl ariaLabel="Tipo" className="w-full max-w-80 shrink-0" options={types} value={type} onChange={setType} disabled={isReadOnly} />
            <NameInput label="Nome do beneficiário" value={name} onChange={setName} disabled={isReadOnly} />
            <SheetGroup title="Aparência">
                <ImageRow label="Foto" image={image} emptyText="Sem foto, usa a inicial" onChange={setImage} onBusyChange={setUploading} disabled={isReadOnly || submitting} />
                <SheetRow label="Cor">
                    <ColorPicker ariaLabel="Cor do avatar" value={color} onChange={setColor} disabled={isFamilyShared} />
                </SheetRow>
            </SheetGroup>
        </RegistryModal>
    );
}
