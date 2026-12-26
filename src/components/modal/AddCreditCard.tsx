import { useState } from "react";
import { CalendarCheck, CalendarClock, Landmark } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { type CreditCard, type Wallet, useFinanceActions, useFinanceCreditCards, useFinanceWallets } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { getNextCardDates } from "../../lib/cardDates";
import { extractCurrencyDigits, formatAmountInputFromValue, formatCurrencyFromDigits, parseAmountInput } from "../../lib/currencyMask";
import { DEFAULT_CREDIT_CARD_ICON, DEFAULT_WALLET_COLOR, isDefaultCreditCardIcon, isDefaultWalletIcon, normalizeWalletColor, normalizeWalletIcon } from "../../lib/walletVisual";
import { ColorPicker } from "../common/ColorPicker";
import { WalletAvatar } from "../common/WalletAvatar";
import { DayOfMonthField } from "../transactions/DayOfMonthField";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../transactions/SingleSelectCombobox";
import { TransactionFieldIcon } from "../transactions/TransactionFieldIcon";
import { WalletOptionContent } from "../transactions/TransactionFormParts";
import { SHEET_TRIGGER_CLASS, SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { CardLimitImpact } from "../transactions/TransactionSummaryPanel";
import { formatCurrencyBRL } from "../transactions/transactionView";
import { Alert } from "../ui/Alert";
import { DeleteCreditCardModal } from "./DeleteCreditCardModal";
import { ImageRow } from "./ImageRow";
import { ArchiveActions, NameInput, PreviewFigure, PreviewItem, RegistryModal, useRegistrySubmit } from "./RegistryModal";

interface AddCreditCardProps {
    mode?: "create" | "edit";
    creditCardId?: string;
    initialCreditCard?: CreditCard;
}

const NO_WALLET_OPTION_ID = "__no-wallet__";

interface BankWalletOption extends ComboboxOptionBase {
    wallet: Wallet | null;
}

function BankWalletOptionContent({ option }: { option: BankWalletOption }) {
    if (option.wallet) {
        return <WalletOptionContent option={{ label: option.label, wallet: option.wallet }} />;
    }
    return (
        <div className="flex items-center gap-2">
            <TransactionFieldIcon icon={Landmark} />
            <span className="truncate text-white/70">{option.label}</span>
        </div>
    );
}

export function AddCreditCard(props: AddCreditCardProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return <CreditCardForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />;
}

function CreditCardForm({ mode = "create", creditCardId, initialCreditCard, justSaved, onSavedAndContinue }: AddCreditCardProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const creditCards = useFinanceCreditCards();
    const wallets = useFinanceWallets();
    const { addCreditCard, deleteCreditCard, setCreditCardActive } = useFinanceActions();
    const { openModal } = useModal();
    const { submitting, error, run } = useRegistrySubmit(onSavedAndContinue);
    const editing = mode === "edit" ? (initialCreditCard ?? creditCards.find((card) => card.id === creditCardId) ?? null) : null;

    const [draftId] = useState(() => editing?.id ?? uuidv4());
    const [name, setName] = useState(editing?.name ?? "");
    const [limitInput, setLimitInput] = useState(editing ? formatAmountInputFromValue(editing.limit) : "");
    const [closingDay, setClosingDay] = useState(editing?.closingDay ?? 10);
    const [dueDay, setDueDay] = useState(editing?.dueDay ?? 15);
    const [bankWalletId, setBankWalletId] = useState(() => (editing ? (editing.bankWalletId ?? "") : (wallets.find((wallet) => wallet.isActive)?.id ?? "")));
    const [color, setColor] = useState(normalizeWalletColor(editing?.color ?? DEFAULT_WALLET_COLOR));
    const [image, setImage] = useState(() => {
        const icon = editing ? normalizeWalletIcon(editing.icon) : DEFAULT_CREDIT_CARD_ICON;
        return isDefaultWalletIcon(icon) || isDefaultCreditCardIcon(icon) ? null : icon;
    });
    const [uploading, setUploading] = useState(false);

    const normalizedName = name.trim();
    const limit = limitInput.trim() ? parseAmountInput(limitInput) : 0;
    const bankWallet = wallets.find((wallet) => wallet.id === bankWalletId) ?? null;
    const walletOptions: BankWalletOption[] = [
        { id: NO_WALLET_OPTION_ID, label: "Sem carteira vinculada", searchText: "sem carteira nenhuma", wallet: null },
        ...wallets.filter((wallet) => wallet.isActive || wallet.id === bankWalletId).map((wallet) => ({ id: wallet.id, label: wallet.name, searchText: wallet.name, wallet })),
    ];
    const card: CreditCard = {
        id: draftId,
        name: normalizedName || "Novo cartão",
        icon: image ?? DEFAULT_CREDIT_CARD_ICON,
        color,
        limit,
        closingDay,
        dueDay,
        bankWalletId: bankWallet?.id ?? null,
        isActive: editing?.isActive ?? true,
        createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    const next = getNextCardDates(closingDay, dueDay);

    const save = async () => {
        if (!limitInput.trim()) throw new Error("Informe o limite do cartão.");
        if (!Number.isFinite(limit) || limit < 0) throw new Error("Limite inválido.");
        await addCreditCard({ ...card, name: normalizedName });
    };

    const confirmDelete = () => {
        if (!editing || editing.isActive) return;
        openModal(<DeleteCreditCardModal creditCard={editing} />);
    };

    return (
        <RegistryModal
            title={editing ? "Editando cartão" : "Novo cartão"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitDisabled={!normalizedName || uploading || (mode === "edit" && !editing)}
            onSubmit={() => void run(save)}
            onContinue={mode === "edit" ? undefined : () => void run(save, "continue")}
            footer={editing ? <ArchiveActions active={editing.isActive} disabled={submitting} onToggle={() => void run(() => (editing.isActive ? deleteCreditCard(editing.id) : setCreditCardActive(editing.id, true)))} onDelete={confirmDelete} /> : null}
            preview={
                <>
                    <PreviewItem
                        mark={<WalletAvatar wallet={card} className="h-8 w-8 shrink-0 rounded-lg border border-white/10" iconSize={16} />}
                        title={card.name}
                        sub={bankWallet?.name ?? "sem carteira vinculada"}
                        value={`R$ ${formatCurrencyBRL(limit)}`}
                    />
                    <CardLimitImpact card={card} delta={0} />
                    <PreviewFigure label="Próximo fechamento" value={next.closing} sub={`vence em ${next.due}`} />
                </>
            }
        >
            {mode === "edit" && !editing ? <Alert tone="warning">Cartão não encontrado.</Alert> : null}
            <NameInput label="Nome do cartão" value={name} onChange={setName} />
            <div className="flex shrink-0 flex-wrap gap-2">
                <DayOfMonthField chip label="Fecha dia" value={closingDay} onChange={setClosingDay} icon={CalendarClock} />
                <DayOfMonthField chip label="Vence dia" value={dueDay} onChange={setDueDay} icon={CalendarCheck} />
            </div>
            <SheetGroup title="Limite e pagamento">
                <SheetRow label="Limite">
                    <input
                        aria-label="Limite"
                        inputMode="numeric"
                        value={limitInput}
                        onChange={(event) => setLimitInput(formatCurrencyFromDigits(extractCurrencyDigits(event.target.value)))}
                        placeholder="R$ 0,00"
                        className="field-embedded-input h-12 w-full border-0 bg-transparent p-0 text-sm tabular-nums text-white outline-none placeholder:text-white/35"
                    />
                </SheetRow>
                <SheetRow label="Paga com">
                    <SingleSelectCombobox
                        hideLabel
                        label="Banco (carteira vinculada)"
                        value={bankWallet?.id ?? NO_WALLET_OPTION_ID}
                        placeholder="Selecione a carteira vinculada"
                        emptyMessage="Nenhuma carteira encontrada."
                        options={walletOptions}
                        onChange={(value) => setBankWalletId(value === NO_WALLET_OPTION_ID ? "" : value)}
                        renderOptionContent={(option) => <BankWalletOptionContent option={option} />}
                        triggerClassName={SHEET_TRIGGER_CLASS}
                    />
                </SheetRow>
            </SheetGroup>
            <SheetGroup title="Aparência">
                <SheetRow label="Cor">
                    <ColorPicker ariaLabel="Cor do cartão" value={color} onChange={setColor} />
                </SheetRow>
                <ImageRow label="Ícone" image={image} emptyText="Padrão do cartão" onChange={setImage} onBusyChange={setUploading} disabled={submitting} />
            </SheetGroup>
        </RegistryModal>
    );
}
