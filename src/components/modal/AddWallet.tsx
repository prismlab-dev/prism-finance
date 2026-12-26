import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { type Wallet, useFinanceActions, useFinanceFavoriteWallet, useFinanceWallets } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { extractCurrencyDigits, formatAmountInputFromValue, formatCurrencyFromDigits, parseAmountInput } from "../../lib/currencyMask";
import { DEFAULT_WALLET_COLOR, DEFAULT_WALLET_ICON, isDefaultWalletIcon, normalizeWalletColor, normalizeWalletIcon } from "../../lib/walletVisual";
import { ColorPicker } from "../common/ColorPicker";
import { WalletAvatar } from "../common/WalletAvatar";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SheetGroup, SheetRow, SheetToggleChip } from "../transactions/TransactionSheet";
import { formatCurrencyBRL } from "../transactions/transactionView";
import { Alert } from "../ui/Alert";
import { ConfirmActionModal } from "./ConfirmActionModal";
import { ImageRow } from "./ImageRow";
import { ArchiveActions, NameInput, PreviewFigure, PreviewItem, RegistryModal, useRegistrySubmit } from "./RegistryModal";

interface AddWalletProps {
    mode?: "create" | "edit";
    walletId?: string;
    initialWallet?: Wallet;
}

export function AddWallet(props: AddWalletProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return <WalletForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />;
}

function WalletForm({ mode = "create", walletId, initialWallet, justSaved, onSavedAndContinue }: AddWalletProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const wallets = useFinanceWallets();
    const favoriteWalletId = useFinanceFavoriteWallet();
    const { addWallet, deleteWallet, permanentlyDeleteWallet, setWalletActive } = useFinanceActions();
    const { openModal } = useModal();
    const { submitting, error, run } = useRegistrySubmit(onSavedAndContinue);
    const editing = mode === "edit" ? (initialWallet ?? wallets.find((wallet) => wallet.id === walletId) ?? null) : null;

    const [name, setName] = useState(editing?.name ?? "");
    const [balanceInput, setBalanceInput] = useState(editing ? formatAmountInputFromValue(editing.initialBalance) : "");
    const [color, setColor] = useState(normalizeWalletColor(editing?.color ?? DEFAULT_WALLET_COLOR));
    const [image, setImage] = useState(() => {
        const icon = editing ? normalizeWalletIcon(editing.icon) : DEFAULT_WALLET_ICON;
        return isDefaultWalletIcon(icon) ? null : icon;
    });
    const [included, setIncluded] = useState(editing?.includeInMainTotals ?? true);
    const [uploading, setUploading] = useState(false);

    const normalizedName = name.trim();
    const icon = image ?? DEFAULT_WALLET_ICON;
    const isFavorite = editing?.id === favoriteWalletId;
    const isActive = editing?.isActive ?? true;

    const initial = balanceInput.trim() ? parseAmountInput(balanceInput) : 0;
    const balance = editing ? editing.balance + initial - editing.initialBalance : initial;
    const total = wallets.filter((wallet) => wallet.isActive && wallet.includeInMainTotals).reduce((sum, wallet) => sum + wallet.balance, 0);
    const nextTotal = total - (editing && isActive && editing.includeInMainTotals ? editing.balance : 0) + (isActive && included ? balance : 0);

    const save = async () => {
        if (!balanceInput.trim()) throw new Error("Informe o saldo inicial da carteira.");
        if (!Number.isFinite(initial) || initial < 0) throw new Error("Saldo inicial inválido.");
        await addWallet({
            id: editing?.id ?? uuidv4(),
            name: normalizedName,
            icon,
            type: editing?.type ?? "checking",
            balance: initial,
            initialBalance: initial,
            currency: editing?.currency ?? "BRL",
            color,
            isActive,
            includeInMainTotals: included,
            createdAt: editing?.createdAt ?? new Date().toISOString(),
        });
    };

    const confirmDelete = () => {
        if (!editing || editing.isActive || isFavorite) return;
        openModal(
            <ConfirmActionModal
                title="Excluir carteira em definitivo?"
                description={`A carteira "${editing.name}" será removida permanentemente.`}
                consequences={[
                    "Transações e transferências ligadas a esta carteira serão removidas em definitivo.",
                    "Compras no cartão e faturas pagas serão mantidas; os pagamentos passam a constar sem carteira.",
                    "Cartões vinculados serão mantidos, sem carteira associada.",
                ]}
                confirmLabel="Excluir em definitivo"
                onConfirm={() => permanentlyDeleteWallet(editing.id)}
            />,
        );
    };

    return (
        <RegistryModal
            title={editing ? "Editando carteira" : "Nova carteira"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitDisabled={!normalizedName || uploading || (mode === "edit" && !editing)}
            onSubmit={() => void run(save)}
            onContinue={mode === "edit" ? undefined : () => void run(save, "continue")}
            footer={editing && !isFavorite ? <ArchiveActions active={editing.isActive} disabled={submitting} onToggle={() => void run(() => (editing.isActive ? deleteWallet(editing.id) : setWalletActive(editing.id, true)))} onDelete={confirmDelete} /> : null}
            preview={
                <>
                    <PreviewItem
                        mark={<WalletAvatar wallet={{ icon, name: normalizedName || "Carteira", color }} className="h-8 w-8 shrink-0 rounded-lg border border-white/10" iconSize={16} />}
                        title={normalizedName || "Nova carteira"}
                        sub={isActive ? "carteira" : "arquivada"}
                        value={`R$ ${formatCurrencyBRL(balance)}`}
                    />
                    <PreviewFigure label="Saldo total" value={`R$ ${formatCurrencyBRL(nextTotal)}`} sub={nextTotal !== total ? `era R$ ${formatCurrencyBRL(total)}` : included && isActive ? undefined : "esta carteira não entra na soma"} />
                </>
            }
        >
            {mode === "edit" && !editing ? <Alert tone="warning">Carteira não encontrada.</Alert> : null}
            <NameInput label="Nome da carteira" value={name} onChange={setName} />
            <div className="flex shrink-0 flex-wrap gap-2">
                <SheetToggleChip
                    label="Saldo atual"
                    value={included ? "in" : "out"}
                    onChange={(value) => setIncluded(value === "in")}
                    options={[
                        { value: "in", label: "Entra no saldo atual", dotClassName: "bg-emerald-400" },
                        { value: "out", label: "Fora do saldo atual", dotClassName: "bg-white/30" },
                    ]}
                />
            </div>
            <SheetGroup title="Saldo">
                <SheetRow label="Saldo inicial">
                    <input
                        aria-label="Saldo inicial"
                        inputMode="numeric"
                        value={balanceInput}
                        onChange={(event) => setBalanceInput(formatCurrencyFromDigits(extractCurrencyDigits(event.target.value)))}
                        placeholder="R$ 0,00"
                        className="field-embedded-input h-12 w-full border-0 bg-transparent p-0 text-sm tabular-nums text-white outline-none placeholder:text-white/35"
                    />
                </SheetRow>
            </SheetGroup>
            <SheetGroup title="Aparência">
                <SheetRow label="Cor">
                    <ColorPicker ariaLabel="Cor da carteira" value={color} onChange={setColor} />
                </SheetRow>
                <ImageRow label="Ícone" image={image} emptyText="Padrão da carteira" onChange={setImage} onBusyChange={setUploading} disabled={submitting} />
            </SheetGroup>
        </RegistryModal>
    );
}
