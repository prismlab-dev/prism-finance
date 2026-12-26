import { differenceInCalendarDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useEffect, useMemo, useState } from "react";
import { type CreditCard, type CreditCardInvoice, type Wallet, useFinanceActions, useFinanceWallets } from "../../context/FinanceContext";
import { getCreditCardInvoiceOpenAmount } from "../../context/finance/invoiceStatus";
import { extractCurrencyDigits, formatAmountInputFromValue, formatCurrencyFromDigits, parseAmountInput } from "../../lib/currencyMask";
import { getLocalTodayDate, parseAppDate } from "../../lib/localDate";
import { useModal } from "../../context/ModalContext";
import { WalletAvatar } from "../common/WalletAvatar";
import { DateField } from "../transactions/DateField";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../transactions/SingleSelectCombobox";
import { handleSheetKeyDown, SHEET_CHIP_ACTIVE_CLASS, SHEET_CHIP_CLASS, SHEET_TRIGGER_CLASS, SheetAmount, SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { SummaryPanel, WalletImpact } from "../transactions/TransactionSummaryPanel";
import { formatCurrencyBRL } from "../transactions/transactionView";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { Kbd } from "../ui/Kbd";

import { ModalPanel } from "./ModalChrome";
import { ModalStructure } from "./ModalStructure";
import { InvoiceReceipt } from "./payInvoice/InvoiceReceipt";
import { PreviewFigure, PreviewItem, REGISTRY_MODAL_WIDTH } from "./RegistryModal";

interface PayCreditCardInvoiceModalProps {
    invoice: CreditCardInvoice;
    creditCard: CreditCard;
    defaultSettleWithoutWallet?: boolean;
}

const NO_WALLET_OPTION_ID = "__no-wallet__";
const ROW_TRIGGER_CLASS = `${SHEET_TRIGGER_CLASS} after:ml-2 after:text-white/40 after:content-['›'] disabled:after:hidden`;

interface WalletOption extends ComboboxOptionBase {
    wallet: Wallet | null;
}

function formatPaymentDate(value: string): string {
    const date = parseAppDate(value);
    if (!date) return value;
    const formatted = date.toLocaleDateString("pt-BR");
    return value === getLocalTodayDate() ? `Hoje, ${formatted}` : formatted;
}

function describeDue(dueDate: string): string {
    const date = parseAppDate(dueDate);
    if (!date) return "";
    const days = differenceInCalendarDays(date, new Date());
    if (days === 0) return " · vence hoje";
    const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? "dia" : "dias"}`;
    return days > 0 ? ` · vence em ${count}` : ` · venceu há ${count}`;
}

function WalletOptionContent({ option }: { option: WalletOption }) {
    if (!option.wallet) {
        return <p className="truncate">{option.label}</p>;
    }

    return (
        <div className="flex items-center gap-2">
            <WalletAvatar wallet={option.wallet} className="h-7 w-7 rounded-md border border-white/[0.12]" iconSize={14} iconStrokeWidth={1.7} />
            <p className="truncate">{option.wallet.name}</p>
        </div>
    );
}

function SelectedWalletContent({ option }: { option: WalletOption }) {
    return (
        <div className="flex items-baseline justify-between gap-3">
            <span className="truncate">{option.label}</span>
            {option.wallet ? <span className="hidden shrink-0 font-mono text-xs text-white/40 sm:inline">saldo R$ {formatCurrencyBRL(option.wallet.balance)}</span> : null}
        </div>
    );
}

export function PayCreditCardInvoiceModal({ invoice, creditCard, defaultSettleWithoutWallet = false }: PayCreditCardInvoiceModalProps) {
    const wallets = useFinanceWallets();
    const activeWallets = useMemo(() => wallets.filter((wallet) => wallet.isActive), [wallets]);
    const { payCreditCardInvoice } = useFinanceActions();
    const { closeModal } = useModal();
    const openAmount = getCreditCardInvoiceOpenAmount(invoice);
    const [walletId, setWalletId] = useState(defaultSettleWithoutWallet ? NO_WALLET_OPTION_ID : creditCard.bankWalletId ?? activeWallets[0]?.id ?? "");
    const [amountInput, setAmountInput] = useState(formatAmountInputFromValue(openAmount));
    const [paymentDate, setPaymentDate] = useState(getLocalTodayDate());
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<{ message: string; failed?: boolean } | null>(null);

    const settleWithoutWallet = walletId === NO_WALLET_OPTION_ID;
    const amount = useMemo(() => parseAmountInput(amountInput), [amountInput]);
    const selectedWallet = useMemo(() => wallets.find((wallet) => wallet.id === walletId) ?? null, [walletId, wallets]);
    const walletOptions = useMemo<WalletOption[]>(
        () => [
            { id: NO_WALLET_OPTION_ID, label: "Nenhuma carteira", searchText: "nenhuma carteira sem carteira", wallet: null },
            ...activeWallets.map((wallet) => ({
                id: wallet.id,
                label: wallet.name,
                searchText: `${wallet.name} ${wallet.balance}`,
                wallet,
            })),
        ],
        [activeWallets],
    );

    useEffect(() => {
        const fallbackWalletId = activeWallets.find((wallet) => wallet.id === creditCard.bankWalletId)?.id ?? activeWallets[0]?.id ?? "";
        if (walletId !== NO_WALLET_OPTION_ID && !activeWallets.some((wallet) => wallet.id === walletId)) {
            setWalletId(fallbackWalletId);
        }
    }, [activeWallets, creditCard.bankWalletId, walletId]);

    const amountError =
        amount <= 0 ? "Informe um valor válido." : amount > openAmount ? `O valor não pode ser maior que o saldo em aberto, R$ ${formatCurrencyBRL(openAmount)}.` : "";
    const payment = amountError ? null : amount;
    const paysAll = amount === openAmount;

    const handleSubmit = async () => {
        if (submitting || amountError) {
            return;
        }

        if (walletId !== NO_WALLET_OPTION_ID && !selectedWallet) {
            setError({ message: "Selecione uma carteira para pagamento." });
            return;
        }

        if (!parseAppDate(paymentDate)) {
            setError({ message: "Informe uma data de pagamento válida." });
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            await payCreditCardInvoice({
                invoiceId: invoice.id,
                walletId: walletId === NO_WALLET_OPTION_ID ? null : (selectedWallet?.id ?? null),
                amount,
                paymentDate,
                settleWithoutWallet,
            });
            closeModal();
        } catch (submitError) {
            console.error("Failed to pay credit card invoice:", submitError);
            // O pagamento entra num snapshot só: se lançou, nada foi aplicado.
            setError({ message: "Não foi possível processar o pagamento. Nada foi alterado.", failed: true });
            setSubmitting(false);
        }
    };

    const invoiceMonth = format(parseAppDate(invoice.closingDate) ?? new Date(), "MMMM", { locale: ptBR });

    return (
        <ModalStructure width={REGISTRY_MODAL_WIDTH} height="auto">
            <ModalPanel className="max-h-full p-0! sm:flex-row">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <header className="shrink-0 px-5 pt-5">
                        <h2 className="text-xs uppercase tracking-[0.08em] text-white/40">Pagar fatura</h2>
                    </header>
                    <div className="elegant-scrollbar mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5" onKeyDown={(event) => handleSheetKeyDown(event, { submit: () => void handleSubmit() })}>
                        <div className="shrink-0">
                            <SheetAmount autoFocus label="Valor do pagamento" value={amountInput} onChange={(value) => setAmountInput(formatCurrencyFromDigits(extractCurrencyDigits(value)))} disabled={submitting} />
                            {amountError ? (
                                <p role="alert" className="mt-2 text-xs text-red-300">
                                    {amountError}
                                </p>
                            ) : (
                                <p className="mt-2 text-xs text-white/55">Valor do pagamento</p>
                            )}
                        </div>

                        <div className="shrink-0">
                            <button type="button" aria-pressed={paysAll} disabled={submitting} onClick={() => setAmountInput(formatAmountInputFromValue(openAmount))} className={`${SHEET_CHIP_CLASS} ${paysAll ? SHEET_CHIP_ACTIVE_CLASS : ""} disabled:opacity-60`}>
                                {paysAll ? "Saldo inteiro" : "Pagar o saldo inteiro"}
                            </button>
                        </div>

                        <div className="shrink-0">
                            <SheetGroup title="Pagamento">
                                <SheetRow label="Carteira">
                                    <SingleSelectCombobox
                                        hideLabel
                                        hideIndicator
                                        label="Carteira"
                                        value={walletId}
                                        placeholder="Selecione uma carteira"
                                        emptyMessage="Nenhuma carteira encontrada."
                                        options={walletOptions}
                                        onChange={setWalletId}
                                        renderOptionContent={(option) => <WalletOptionContent option={option} />}
                                        renderSelectedContent={(option) => <SelectedWalletContent option={option} />}
                                        triggerClassName={ROW_TRIGGER_CLASS}
                                        disabled={submitting}
                                    />
                                </SheetRow>
                                <SheetRow label="Data">
                                    <DateField chip hideLabel label="Data do pagamento" value={paymentDate} onChange={setPaymentDate} formatValue={formatPaymentDate} triggerClassName={ROW_TRIGGER_CLASS} disabled={submitting} />
                                </SheetRow>
                            </SheetGroup>
                        </div>

                        {settleWithoutWallet ? (
                            <p className="shrink-0 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-[13px] leading-relaxed text-white/55">
                                Sem carteira, o pagamento quita a fatura, mas não mexe em nenhum saldo nem entra nos relatórios de caixa.
                            </p>
                        ) : null}

                        {error ? <Alert tone="error">{error.message}</Alert> : null}

                        <PreviewItem
                            mark={<WalletAvatar wallet={creditCard} className="h-8 w-8 rounded-lg border border-white/[0.12]" iconSize={16} iconStrokeWidth={1.7} />}
                            title={creditCard.name}
                            sub={`Fatura de ${invoiceMonth}${describeDue(invoice.dueDate)}`}
                        />
                    </div>
                </div>

                <SummaryPanel
                    onClose={closeModal}
                    closeDisabled={submitting}
                    actions={
                        <>
                            <Button variant={submitting ? "secondary" : "ghost"} onClick={closeModal} disabled={submitting} className="h-10 w-full gap-2">
                                Cancelar
                                {submitting ? null : <Kbd keys={["Esc"]} className="max-sm:hidden" />}
                            </Button>
                            <Button variant="primary" onClick={() => void handleSubmit()} disabled={submitting || Boolean(amountError)} aria-keyshortcuts="Enter" className="h-10 w-full gap-2">
                                {submitting ? "Pagando…" : error?.failed ? "Tentar de novo" : "Pagar fatura"}
                                {submitting || amountError ? null : <Kbd keys={["Enter"]} className="max-sm:hidden" />}
                            </Button>
                        </>
                    }
                >
                    {settleWithoutWallet ? (
                        <PreviewFigure label="Saldo das carteiras" value="Sem mudança" sub="nenhum dinheiro sai por aqui" />
                    ) : (
                        <WalletImpact wallet={selectedWallet ?? undefined} delta={-(payment ?? 0)} note={amountError ? "corrija o valor para ver como fica" : undefined} />
                    )}
                    <InvoiceReceipt invoice={invoice} payment={payment} />
                </SummaryPanel>
            </ModalPanel>
        </ModalStructure>
    );
}
