import { CalendarClock, CircleDollarSign, Flag, Image as ImageIcon, Link2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import type { Category, Wallet, WishItem, WishItemPriority } from "../../context/FinanceContext";
import { SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, useFinanceActions, useFinanceCategories, useFinanceWallets, useFinanceWishItems } from "../../context/FinanceContext";
import { formatGoalMonth, shiftGoalMonth } from "../pages/goals/goalFormat";
import { getCurrentMonthKey } from "../pages/planning/planningTimelineUtils";
import { DEFAULT_EXPENSE_CATEGORY_ID } from "../../context/finance/constants";
import { useModal } from "../../context/ModalContext";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../lib/currencyMask";
import { WISH_ITEM_PRIORITY_OPTIONS } from "../../lib/wishlistPriority";
import { CategoryOptionContent, WalletOptionContent } from "../transactions/TransactionFormParts";
import { FIELD_EMBEDDED_INPUT_CLASS, FIELD_ICON_CONTROL_CLASS } from "../transactions/transactionForm.constants";
import { IconTextField } from "../transactions/IconTextField";
import { TransactionFieldIcon } from "../transactions/TransactionFieldIcon";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../transactions/SingleSelectCombobox";
import { ModalBody, ModalCancelButton, ModalFooter, ModalFooterAction, ModalHeader, ModalPanel, ModalPrimaryButton } from "./ModalChrome";
import { ModalStructure } from "./ModalStructure";

interface CategoryOption extends ComboboxOptionBase {
    category: Category;
    level: 0 | 1;
    rootCategoryId: string;
    categoryId: string;
}

interface WalletChoice extends ComboboxOptionBase {
    wallet: Wallet | null;
}

const NO_VALUE = "none";
const TARGET_MONTH_RANGE = 120;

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

export function AddWishItem({ mode = "create", wishItemId, initialWishItem }: AddWishItemProps) {
    const categories = useFinanceCategories();
    const wishItems = useFinanceWishItems();
    const { addWishItem, removeWishItem } = useFinanceActions();
    const { closeModal } = useModal();
    const [amountDigits, setAmountDigits] = useState("");
    const [categoryId, setCategoryId] = useState(DEFAULT_EXPENSE_CATEGORY_ID);
    const [priority, setPriority] = useState<WishItemPriority>(2);
    const [description, setDescription] = useState("");
    const [link, setLink] = useState("");
    const [imageUrl, setImageUrl] = useState("");
    const [targetMonth, setTargetMonth] = useState(NO_VALUE);
    const [walletId, setWalletId] = useState(NO_VALUE);
    const wallets = useFinanceWallets();
    const [submitting, setSubmitting] = useState(false);

    const editingWishItem = useMemo(() => {
        if (mode !== "edit") {
            return null;
        }
        if (initialWishItem) {
            return initialWishItem;
        }
        if (!wishItemId) {
            return null;
        }
        return wishItems.find((item) => item.id === wishItemId) ?? null;
    }, [initialWishItem, mode, wishItemId, wishItems]);

    const availableCategories = useMemo(
        () => categories.filter((category) => category.type === "expense" && category.id !== SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID && category.isActive),
        [categories],
    );

    const categoryOptions = useMemo<CategoryOption[]>(() => {
        const subCategoriesByRoot = new Map<string, Category[]>();

        for (const category of availableCategories) {
            if (!category.parentId) {
                continue;
            }

            const rootCategories = subCategoriesByRoot.get(category.parentId) ?? [];
            rootCategories.push(category);
            subCategoriesByRoot.set(category.parentId, rootCategories);
        }

        return availableCategories
            .filter((category) => !category.parentId)
            .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
            .flatMap((rootCategory) => {
                const rootOption: CategoryOption = {
                    id: `root:${rootCategory.id}`,
                    label: rootCategory.name,
                    searchText: rootCategory.name,
                    category: rootCategory,
                    level: 0,
                    rootCategoryId: rootCategory.id,
                    categoryId: rootCategory.id,
                };

                const subCategoryOptions = (subCategoriesByRoot.get(rootCategory.id) ?? [])
                    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
                    .map((subCategory) => ({
                        id: `sub:${subCategory.id}`,
                        label: subCategory.name,
                        searchText: `${subCategory.name} ${rootCategory.name}`,
                        category: subCategory,
                        level: 1 as const,
                        rootCategoryId: rootCategory.id,
                        categoryId: subCategory.id,
                    }));

                return [rootOption, ...subCategoryOptions];
            });
    }, [availableCategories]);

    const monthOptions = useMemo<ComboboxOptionBase[]>(() => {
        const current = getCurrentMonthKey();
        const keys = Array.from({ length: TARGET_MONTH_RANGE }, (_, index) => shiftGoalMonth(current, index));
        if (targetMonth !== NO_VALUE && !keys.includes(targetMonth)) keys.unshift(targetMonth);
        return [{ id: NO_VALUE, label: "Sem mês alvo", searchText: "sem mes alvo" }, ...keys.map((key) => ({ id: key, label: formatGoalMonth(key), searchText: `${formatGoalMonth(key)} ${key}` }))];
    }, [targetMonth]);

    const walletChoices = useMemo<WalletChoice[]>(
        () => [
            { id: NO_VALUE, label: "Sem carteira (desejo)", searchText: "sem carteira desejo", wallet: null },
            ...wallets.filter((wallet) => wallet.isActive || wallet.id === walletId).map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet })),
        ],
        [walletId, wallets],
    );

    const selectedCategoryOptionId = useMemo(() => {
        if (!categoryId) {
            return "";
        }

        const selectedOption = categoryOptions.find((option) => option.categoryId === categoryId);
        return selectedOption?.id ?? "";
    }, [categoryId, categoryOptions]);

    const amountValue = parseCurrencyDigitsToNumber(amountDigits);
    const normalizedDescription = description.trim();
    const normalizedLink = normalizeUrl(link);
    const normalizedImageUrl = normalizeUrl(imageUrl);
    const canSubmit = amountValue > 0 && normalizedDescription.length > 0 && categoryOptions.some((option) => option.categoryId === categoryId);
    const isEditMode = mode === "edit" && Boolean(editingWishItem);

    useEffect(() => {
        if (editingWishItem) {
            setAmountDigits(String(Math.round(editingWishItem.value * 100)));
            setCategoryId(editingWishItem.categoryId);
            setPriority(editingWishItem.priority);
            setDescription(editingWishItem.description);
            setLink(editingWishItem.link ?? "");
            setImageUrl(editingWishItem.imageUrl ?? "");
            setTargetMonth(editingWishItem.targetMonth ?? NO_VALUE);
            setWalletId(editingWishItem.walletId ?? NO_VALUE);
            return;
        }

        setAmountDigits("");
        setCategoryId(DEFAULT_EXPENSE_CATEGORY_ID);
        setPriority(2);
        setDescription("");
        setLink("");
        setImageUrl("");
        setTargetMonth(NO_VALUE);
        setWalletId(NO_VALUE);
    }, [editingWishItem]);

    const handleCategorySelect = (optionId: string) => {
        const selectedOption = categoryOptions.find((option) => option.id === optionId);
        if (!selectedOption) {
            return;
        }

        setCategoryId(selectedOption.categoryId);
    };

    const runAction = async (action: () => Promise<boolean>) => {
        if (submitting) {
            return;
        }

        setSubmitting(true);
        try {
            const success = await action();
            if (success) {
                closeModal();
                return;
            }
            setSubmitting(false);
        } catch (error) {
            console.error("Failed to submit wish item modal:", error);
            setSubmitting(false);
        }
    };

    const handleSubmit = () =>
        runAction(async () => {
            const targetWishItem = editingWishItem;
            if ((mode === "edit" && !targetWishItem) || !canSubmit) {
                return false;
            }

            await addWishItem({
                status: "active",
                completedAt: null,
                paidAmount: null,
                completionTransactionId: null,
                countsInHeader: null,
                ...targetWishItem,
                id: targetWishItem?.id ?? uuidv4(),
                userId: targetWishItem?.userId ?? null,
                value: amountValue,
                categoryId,
                priority,
                description: normalizedDescription,
                link: normalizedLink,
                imageUrl: normalizedImageUrl,
                targetMonth: targetMonth === NO_VALUE ? null : targetMonth,
                walletId: walletId === NO_VALUE ? null : walletId,
                isActive: targetWishItem?.isActive ?? true,
                createdAt: targetWishItem?.createdAt ?? new Date().toISOString(),
            });

            return true;
        });

    const handleRemove = () =>
        runAction(async () => {
            if (!editingWishItem) {
                return false;
            }

            await removeWishItem(editingWishItem.id);
            return true;
        });

    return (
        <ModalStructure height="auto" width="620px">
            <ModalPanel>
                <ModalHeader title={isEditMode ? "Editando meta" : "Nova meta"} disabled={submitting} />

                <ModalBody className="flex flex-col gap-2">
                    {mode === "edit" && !editingWishItem ? <p className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">Item não encontrado.</p> : null}

                    <IconTextField ariaLabel="Descrição" value={description} onChange={setDescription} placeholder="Qual é a meta? Ex.: Viagem, carro, Kindle" />

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className={`${FIELD_ICON_CONTROL_CLASS} flex min-h-[50px] items-center gap-2`}>
                            <TransactionFieldIcon icon={CircleDollarSign} />
                            <input
                                aria-label="Valor"
                                type="text"
                                inputMode="numeric"
                                value={formatCurrencyFromDigits(amountDigits)}
                                onChange={(event) => setAmountDigits(extractCurrencyDigits(event.target.value))}
                                className={`${FIELD_EMBEDDED_INPUT_CLASS} tabular-nums`}
                                placeholder="R$ 0,00"
                            />
                        </label>

                        <SingleSelectCombobox
                            label="Categoria"
                            hideLabel
                            value={selectedCategoryOptionId}
                            placeholder="Selecione uma categoria"
                            emptyMessage="Nenhuma categoria disponível."
                            options={categoryOptions}
                            onChange={handleCategorySelect}
                            renderOptionContent={(option) => <CategoryOptionContent option={option} />}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <SingleSelectCombobox
                            label="Mês alvo"
                            hideLabel
                            value={targetMonth}
                            placeholder="Mês alvo"
                            emptyMessage="Nenhum mês encontrado."
                            options={monthOptions}
                            onChange={setTargetMonth}
                            leadingIcon={<CalendarClock size={16} />}
                            renderOptionContent={(option) => <span className="truncate">{option.label}</span>}
                        />
                        <SingleSelectCombobox
                            label="Carteira"
                            hideLabel
                            value={walletId}
                            placeholder="Carteira onde vai guardar"
                            emptyMessage="Nenhuma carteira encontrada."
                            options={walletChoices}
                            onChange={setWalletId}
                            renderOptionContent={(option) => (option.wallet ? <WalletOptionContent option={{ label: option.label, wallet: option.wallet }} /> : <span className="truncate">{option.label}</span>)}
                        />
                    </div>

                    <div className="flex gap-1 rounded-xl border border-white/[0.1] bg-black/35 p-1" role="radiogroup" aria-label="Prioridade">
                        {WISH_ITEM_PRIORITY_OPTIONS.map((option) => {
                            const isSelected = priority === option.value;

                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={isSelected}
                                    onClick={() => setPriority(option.value)}
                                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isSelected ? "" : "text-white/65 hover:bg-white/[0.06]"}`}
                                    style={isSelected ? { color: option.color, backgroundColor: `${option.color}26` } : undefined}
                                >
                                    <Flag size={14} style={isSelected ? undefined : { color: option.color }} />
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>

                    <IconTextField ariaLabel="Link do produto" value={link} onChange={setLink} placeholder="Link do produto (opcional)" icon={Link2} />
                    <IconTextField ariaLabel="Link da imagem" value={imageUrl} onChange={setImageUrl} placeholder="Link da imagem (opcional)" icon={ImageIcon} />
                </ModalBody>

                <ModalFooter
                    start={
                        isEditMode && editingWishItem ? (
                            <ModalFooterAction tone="danger" onClick={() => void handleRemove()} disabled={submitting}>
                                <Trash2 size={15} /> Remover
                            </ModalFooterAction>
                        ) : null
                    }
                >
                    <ModalCancelButton disabled={submitting} />
                    <ModalPrimaryButton onClick={() => void handleSubmit()} disabled={(mode === "edit" && !editingWishItem) || !canSubmit || submitting}>
                        {submitting ? "Salvando..." : "Salvar"}
                    </ModalPrimaryButton>
                </ModalFooter>
            </ModalPanel>
        </ModalStructure>
    );
}
