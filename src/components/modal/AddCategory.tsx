import { useMemo, useState } from "react";
import { FolderTree } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, type Category, useFinanceActions, useFinanceCategories } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { selectableParentCategories } from "../../context/finance/categoryTree";
import { isInvoicePaymentCategoryId } from "../../context/finance/helpers";
import { getCategoryIconComponent, normalizeCategoryIconName } from "../../lib/categoryIcons";
import { CategoryIconPicker } from "../common/CategoryIconPicker";
import { ColorPicker } from "../common/ColorPicker";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../transactions/SingleSelectCombobox";
import { TransactionFieldIcon } from "../transactions/TransactionFieldIcon";
import { CategoryOptionContent } from "../transactions/TransactionFormParts";
import { SHEET_TRIGGER_CLASS, SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { Alert } from "../ui/Alert";
import { SegmentedControl } from "../ui/SegmentedControl";
import { ConfirmActionModal } from "./ConfirmActionModal";
import { ModalStructure } from "./ModalStructure";
import { ArchiveActions, NameInput, PreviewFigure, PreviewItem, REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "./RegistryModal";

const NO_PARENT_OPTION_ID = "__no-parent__";
const DEFAULT_CATEGORY_COLOR = "#64748B";

const CATEGORY_TYPES: { value: Category["type"]; label: string }[] = [
    { value: "expense", label: "Despesa" },
    { value: "income", label: "Receita" },
];

interface ParentOption extends ComboboxOptionBase {
    category: Category | null;
}

interface AddCategoryProps {
    mode?: "create" | "edit";
    categoryId?: string;
    initialCategory?: Category;
}

function ParentOptionContent({ option }: { option: ParentOption }) {
    if (option.category) {
        return <CategoryOptionContent option={{ label: option.label, category: option.category, level: 0 }} />;
    }
    return (
        <div className="flex items-center gap-2">
            <TransactionFieldIcon icon={FolderTree} />
            <span className="truncate text-white/70">{option.label}</span>
        </div>
    );
}

function CategoryMark({ icon, type, color }: { icon: string | null | undefined; type: Category["type"]; color: string }) {
    const Icon = getCategoryIconComponent(icon, type);
    return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ color, backgroundColor: `${color}26` }}>
            <Icon size={17} />
        </span>
    );
}

function collectDescendantIds(categories: Category[], rootId: string): Set<string> {
    const descendants = new Set<string>();
    const queue = [rootId];
    while (queue.length > 0) {
        const parentId = queue.shift();
        categories.forEach((candidate) => {
            if (candidate.parentId === parentId && !descendants.has(candidate.id)) {
                descendants.add(candidate.id);
                queue.push(candidate.id);
            }
        });
    }
    return descendants;
}

export function AddCategory(props: AddCategoryProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <CategoryForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />
        </ModalStructure>
    );
}

function CategoryForm({ mode = "create", categoryId, initialCategory, justSaved, onSavedAndContinue }: AddCategoryProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const categories = useFinanceCategories();
    const { addCategory, permanentlyDeleteCategory, setCategoryActive } = useFinanceActions();
    const { openModal } = useModal();
    const { submitting, error, run } = useRegistrySubmit(onSavedAndContinue);
    const editing = mode === "edit" ? (initialCategory ?? categories.find((item) => item.id === categoryId) ?? null) : null;

    const [name, setName] = useState(editing?.name ?? "");
    const [type, setType] = useState<Category["type"]>(editing?.type ?? "expense");
    const [chosenParentId, setParentId] = useState(editing?.parentId ?? "");
    const [icon, setIcon] = useState(() => normalizeCategoryIconName(editing?.icon, editing?.type ?? "expense"));
    const [color, setColor] = useState(editing?.color ?? DEFAULT_CATEGORY_COLOR);

    const availableParents = useMemo(() => {
        const blocked = editing ? collectDescendantIds(categories, editing.id).add(editing.id) : new Set<string>();
        return selectableParentCategories(categories, type, editing, blocked.size > 1).filter((item) => !isInvoicePaymentCategoryId(item.id) && !blocked.has(item.id));
    }, [categories, editing, type]);
    const parentOptions: ParentOption[] = [
        { id: NO_PARENT_OPTION_ID, label: "Sem categoria maior", searchText: "sem categoria maior nenhuma", category: null },
        ...availableParents.map((category) => ({ id: category.id, label: category.name, searchText: category.name, category })),
    ];

    const parent = availableParents.find((item) => item.id === chosenParentId) ?? null;
    const normalizedName = name.trim();
    const isInvoicePayment = editing?.id === SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID;

    const save = () =>
        addCategory({
            id: editing?.id ?? uuidv4(),
            userId: editing?.userId ?? null,
            parentId: isInvoicePayment ? null : (parent?.id ?? null),
            name: normalizedName,
            type: isInvoicePayment ? "expense" : (parent?.type ?? type),
            icon: normalizeCategoryIconName(icon, isInvoicePayment ? "expense" : type),
            color,
            isActive: editing?.isActive ?? true,
            isSystem: false,
            sortOrder: editing?.sortOrder ?? 0,
            createdAt: editing?.createdAt ?? new Date().toISOString(),
        });

    const confirmDelete = () => {
        if (!editing || editing.isActive || isInvoicePayment) return;
        openModal(
            <ConfirmActionModal
                title="Excluir categoria permanentemente?"
                description={`A categoria "${editing.name}" será removida permanentemente.`}
                consequences={["A categoria e todas as subcategorias dela serão removidas em definitivo.", "Transações relacionadas passarão automaticamente para categoria padrão."]}
                confirmLabel="Excluir"
                onConfirm={() => permanentlyDeleteCategory(editing.id)}
            />,
        );
    };

    return (
        <RegistryModal
            title={editing ? "Editando categoria" : "Nova categoria"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitDisabled={!normalizedName || (mode === "edit" && !editing)}
            onSubmit={() => void run(save)}
            onContinue={mode === "edit" ? undefined : () => void run(save, "continue")}
            footer={editing && !isInvoicePayment ? <ArchiveActions active={editing.isActive} disabled={submitting} onToggle={() => void run(() => setCategoryActive(editing.id, !editing.isActive))} onDelete={confirmDelete} /> : null}
            preview={
                <>
                    {parent ? <PreviewItem mark={<CategoryMark icon={parent.icon} type={parent.type} color={parent.color ?? DEFAULT_CATEGORY_COLOR} />} title={parent.name} sub="categoria maior" /> : null}
                    <div className={`shrink-0 ${parent ? "ml-6" : ""}`}>
                        <PreviewItem mark={<CategoryMark icon={icon} type={type} color={color} />} title={normalizedName || "Nova categoria"} sub={parent ? "subcategoria" : type === "income" ? "receita" : "despesa"} />
                    </div>
                    {normalizedName ? <PreviewFigure label="No lançamento" value={parent ? `${parent.name} › ${normalizedName}` : normalizedName} sub={parent ? `entra nos relatórios de ${parent.name}` : undefined} /> : null}
                </>
            }
        >
            {mode === "edit" && !editing ? <Alert tone="warning">Categoria não encontrada.</Alert> : null}
            {isInvoicePayment ? <Alert tone="info">Essa categoria é nativa dos pagamentos de fatura. Você pode editar apenas nome, cor e ícone.</Alert> : null}
            <SegmentedControl ariaLabel="Tipo" className="w-full max-w-64 shrink-0" options={CATEGORY_TYPES} value={type} onChange={setType} disabled={isInvoicePayment} />
            <NameInput label="Nome da categoria" value={name} onChange={setName} />
            <SheetGroup title="Onde fica">
                <SheetRow label="Categoria maior">
                    <SingleSelectCombobox
                        hideLabel
                        label="Categoria maior"
                        value={parent?.id ?? NO_PARENT_OPTION_ID}
                        placeholder="Sem categoria maior"
                        emptyMessage="Nenhuma categoria encontrada."
                        options={parentOptions}
                        onChange={(value) => setParentId(value === NO_PARENT_OPTION_ID ? "" : value)}
                        renderOptionContent={(option) => <ParentOptionContent option={option} />}
                        triggerClassName={SHEET_TRIGGER_CLASS}
                        disabled={isInvoicePayment}
                    />
                </SheetRow>
            </SheetGroup>
            <SheetGroup title="Aparência">
                <SheetRow label="Cor">
                    <ColorPicker ariaLabel="Cor da categoria" value={color} onChange={setColor} />
                </SheetRow>
            </SheetGroup>
            <div className="shrink-0">
                <CategoryIconPicker value={icon} categoryType={type} onChange={setIcon} color={color} />
            </div>
        </RegistryModal>
    );
}
