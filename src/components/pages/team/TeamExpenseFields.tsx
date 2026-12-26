import { WalletAvatar } from "../../common/WalletAvatar";
import { SkeletonBlock } from "../../loading/SkeletonPrimitives";
import { SingleSelectCombobox } from "../../transactions/SingleSelectCombobox";
import { TransactionDetailsRows } from "../../transactions/TransactionDetailsRows";
import { CategoryOptionContent } from "../../transactions/TransactionFormParts";
import { SHEET_TRIGGER_CLASS, SheetGroup, SheetRow } from "../../transactions/TransactionSheet";
import type { TransactionDetailsController } from "../../transactions/useTransactionDetails";
import type { PaymentOption, TeamCategoryOption } from "./useTeamExpenseOptions";

function PaymentOptionContent({ option }: { option: PaymentOption }) {
    return (
        <div className="flex min-w-0 items-center gap-2">
            <WalletAvatar wallet={option.source} className="h-7 w-7 rounded-md border border-white/[0.12]" iconSize={14} iconStrokeWidth={1.7} />
            <span className="truncate">{option.label}</span>
            <span className="ml-auto shrink-0 text-xs text-white/40">{option.isCard ? "Cartão" : "Carteira"}</span>
        </div>
    );
}

interface TeamExpenseFieldsProps {
    isIncome: boolean;
    title: string;
    onTitleChange: (value: string) => void;
    categoryId: string;
    categoryOptions: TeamCategoryOption[];
    categoriesLoading: boolean;
    onCategoryChange: (id: string) => void;
    paymentId: string;
    paymentOptions: PaymentOption[];
    onPaymentChange: (id: string) => void;
    /** Resumo das parcelas no cartão, ex.: "6x, primeira na fatura de janeiro". */
    installmentsSummary?: string;
    disabled: boolean;
}

export function TeamExpenseFields({ isIncome, title, onTitleChange, categoryId, categoryOptions, categoriesLoading, onCategoryChange, paymentId, paymentOptions, onPaymentChange, installmentsSummary, disabled }: TeamExpenseFieldsProps) {
    const paymentLabel = isIncome ? "Recebido em" : "Pago com";

    return (
        <>
            <SheetGroup title="O quê">
                <SheetRow label="Descrição">
                    <input
                        aria-label="Descrição"
                        className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/40 disabled:cursor-not-allowed"
                        placeholder={isIncome ? "Descrição da receita" : "Descrição da despesa"}
                        value={title}
                        onChange={(event) => onTitleChange(event.target.value)}
                        maxLength={160}
                        disabled={disabled}
                    />
                </SheetRow>
                <SheetRow label="Categoria">
                    {categoriesLoading ? (
                        <div role="status" aria-label="Carregando categorias"><SkeletonBlock className="h-5 w-40 rounded-md" /></div>
                    ) : (
                        <SingleSelectCombobox hideLabel label="Categoria" triggerClassName={SHEET_TRIGGER_CLASS} value={categoryId} placeholder={categoryOptions.length ? "Selecione uma categoria" : "Nenhuma categoria da equipe"} emptyMessage="Nenhuma categoria da equipe." options={categoryOptions} onChange={onCategoryChange} renderOptionContent={(option) => <CategoryOptionContent option={option} />} renderSelectedContent={(option) => <span className="truncate">{option.path}</span>} disabled={disabled} />
                    )}
                </SheetRow>
            </SheetGroup>

            <SheetGroup title={isIncome ? "Para onde vai" : "De onde sai"}>
                <SheetRow label={paymentLabel}>
                    <SingleSelectCombobox hideLabel label={paymentLabel} triggerClassName={SHEET_TRIGGER_CLASS} value={paymentId} placeholder={paymentOptions.length ? "Selecione" : isIncome ? "Cadastre uma carteira" : "Cadastre uma carteira ou cartão"} emptyMessage="Cadastre uma carteira ou cartão nas suas finanças." options={paymentOptions} onChange={onPaymentChange} renderOptionContent={(option) => <PaymentOptionContent option={option} />} disabled={disabled} />
                </SheetRow>
                {installmentsSummary ? (
                    <SheetRow label="Parcelas">
                        <span className="text-sm text-white">{installmentsSummary}</span>
                    </SheetRow>
                ) : null}
            </SheetGroup>
        </>
    );
}

interface TeamExpenseExtrasProps {
    note: string;
    onNoteChange: (value: string) => void;
    details: TransactionDetailsController;
    disabled: boolean;
}

/** Grupo "Mais": a observação que a equipe vê e os anexos. */
export function TeamExpenseExtras({ note, onNoteChange, details, disabled }: TeamExpenseExtrasProps) {
    return (
        <SheetGroup title="Mais">
            <SheetRow label="Observação">
                <textarea
                    aria-label="Observação para a equipe"
                    rows={1}
                    value={note}
                    onChange={(event) => onNoteChange(event.target.value)}
                    disabled={disabled}
                    maxLength={2000}
                    placeholder="Visível para a equipe"
                    className="field-sizing-content block max-h-40 min-h-12 w-full resize-none bg-transparent py-3.5 text-sm leading-5 text-white outline-none placeholder:text-white/40 disabled:cursor-not-allowed"
                />
            </SheetRow>
            <TransactionDetailsRows hideAnnotation details={details} disabled={disabled} />
        </SheetGroup>
    );
}
