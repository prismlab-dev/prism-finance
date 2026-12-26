import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import type { WishItem, WishItemPriority } from "../../context/FinanceContext";
import { useFinanceActions, useFinanceWishItems } from "../../context/FinanceContext";
import { DEFAULT_EXPENSE_CATEGORY_ID } from "../../context/finance/constants";
import { goalStartMonth } from "../../context/finance/goals/goalPlanning";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../lib/currencyMask";
import { getCurrentMonthKey } from "../../lib/monthKey";
import { savingMonthCount } from "../pages/goals/goalShortcuts";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SheetAmount, SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { Alert } from "../ui/Alert";
import { ModalFooterAction } from "./ModalChrome";
import { ModalStructure } from "./ModalStructure";
import { PlanningMonthField } from "./PlanningSimulationModal";
import { REGISTRY_MODAL_WIDTH, RegistryModal, useRegistrySubmit } from "./RegistryModal";
import { useGoalCategoryOptions } from "./useGoalCategoryOptions";
import { WishItemChips } from "./WishItemChips";
import { WishItemPreview } from "./WishItemPreview";

const ROW_INPUT_CLASS = "field-embedded-input h-12 w-full border-0 bg-transparent p-0 text-sm text-white outline-none placeholder:text-white/35";
const ROW_ACTION_CLASS = "rounded px-1 text-white/55 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

interface AddWishItemProps {
    mode?: "create" | "edit";
    wishItemId?: string;
    initialWishItem?: WishItem;
}

function normalizeUrl(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }

    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }

    return `https://${trimmed}`;
}

export function AddWishItem(props: AddWishItemProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <WishItemForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />
        </ModalStructure>
    );
}

function WishItemForm({ mode = "create", wishItemId, initialWishItem, justSaved, onSavedAndContinue }: AddWishItemProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const wishItems = useFinanceWishItems();
    const { addWishItem, removeWishItem } = useFinanceActions();
    const { submitting, error, run } = useRegistrySubmit(onSavedAndContinue);
    const editing = mode === "edit" ? (initialWishItem ?? wishItems.find((item) => item.id === wishItemId) ?? null) : null;

    const [newId] = useState(() => uuidv4());
    const [amountDigits, setAmountDigits] = useState(editing ? String(Math.round(editing.value * 100)) : "");
    const [categoryId, setCategoryId] = useState(editing?.categoryId ?? DEFAULT_EXPENSE_CATEGORY_ID);
    const [priority, setPriority] = useState<WishItemPriority>(editing?.priority ?? 2);
    const [description, setDescription] = useState(editing?.description ?? "");
    const [link, setLink] = useState(editing?.link ?? "");
    const [imageUrl, setImageUrl] = useState(editing?.imageUrl ?? "");
    const [targetMonth, setTargetMonth] = useState(editing?.targetMonth ?? "");
    const [startMonth, setStartMonth] = useState(() => (editing ? goalStartMonth(editing) : getCurrentMonthKey()));

    const categoryOptions = useGoalCategoryOptions();
    const hasCategory = categoryOptions.some((option) => option.id === categoryId);
    // O que vai ser salvo; a coluna "Como vai ficar" lê daqui também.
    const draft: WishItem = {
        status: "active",
        completedAt: null,
        paidAmount: null,
        completionTransactionId: null,
        countsInHeader: null,
        movements: [],
        ...editing,
        id: editing?.id ?? newId,
        userId: editing?.userId ?? null,
        value: parseCurrencyDigitsToNumber(amountDigits),
        categoryId,
        priority,
        description: description.trim(),
        link: normalizeUrl(link),
        imageUrl: normalizeUrl(imageUrl),
        targetMonth: targetMonth || null,
        startMonth,
        isActive: editing?.isActive ?? true,
        createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    const notFound = mode === "edit" && !editing;
    const canSubmit = !notFound && draft.value > 0 && draft.description.length > 0 && hasCategory;
    const save = () => addWishItem(draft);
    const monthCount = savingMonthCount(draft, getCurrentMonthKey());

    return (
        <RegistryModal
            title={editing ? "Editando meta" : "Nova meta"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitDisabled={!canSubmit}
            onSubmit={() => void run(save)}
            onContinue={mode === "edit" ? undefined : () => void run(save, "continue")}
            footer={
                editing ? (
                    <ModalFooterAction tone="danger" onClick={() => void run(() => removeWishItem(editing.id))} disabled={submitting}>
                        Remover meta
                    </ModalFooterAction>
                ) : null
            }
            preview={<WishItemPreview draft={draft} />}
        >
            {notFound ? <Alert tone="warning">Item não encontrado.</Alert> : null}
            <div className="shrink-0">
                <SheetAmount label="Valor da meta" autoFocus={!editing} value={amountDigits ? formatCurrencyFromDigits(amountDigits) : ""} onChange={(value) => setAmountDigits(extractCurrencyDigits(value))} />
            </div>
            <WishItemChips priority={priority} onPriorityChange={setPriority} categoryId={categoryId} onCategoryChange={setCategoryId} />
            <SheetGroup title="Detalhes">
                <SheetRow label="Nome">
                    <input aria-label="Nome da meta" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={70} placeholder="Nome da meta" className={ROW_INPUT_CLASS} />
                </SheetRow>
                <SheetRow label="Começar em">
                    <PlanningMonthField label="Começar a guardar em" value={startMonth} onChange={(value) => setStartMonth(value || getCurrentMonthKey())} bare />
                </SheetRow>
                <SheetRow label="Mês alvo" meta={monthCount ? `${monthCount} ${monthCount === 1 ? "mês" : "meses"}` : undefined}>
                    <PlanningMonthField label="Mês alvo" emptyLabel="Sem mês alvo" value={targetMonth} onChange={setTargetMonth} bare />
                </SheetRow>
            </SheetGroup>
            <SheetGroup title="Mais">
                <SheetRow label="Link" meta={draft.link ? <a href={draft.link} target="_blank" rel="noreferrer" className={ROW_ACTION_CLASS}>abrir</a> : undefined}>
                    <input aria-label="Link do produto" inputMode="url" value={link} onChange={(event) => setLink(event.target.value)} placeholder="Link do produto (opcional)" className={ROW_INPUT_CLASS} />
                </SheetRow>
                <SheetRow label="Foto" meta={imageUrl ? <button type="button" onClick={() => setImageUrl("")} className={ROW_ACTION_CLASS}>limpar</button> : undefined}>
                    <input aria-label="Link da imagem" inputMode="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="Link da imagem (opcional)" className={ROW_INPUT_CLASS} />
                </SheetRow>
            </SheetGroup>
        </RegistryModal>
    );
}
