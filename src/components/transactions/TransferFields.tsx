import { useMemo } from "react";
import { getLocalDateFromOffset } from "../../lib/localDate";
import type { Tag } from "../../context/FinanceContext";
import { BeneficiaryAvatar } from "../common/BeneficiaryAvatar";
import { DateField } from "./DateField";
import { MultiSelectCombobox } from "./MultiSelectCombobox";
import { SingleSelectCombobox, type ComboboxOptionBase } from "./SingleSelectCombobox";
import { TransactionDetailsRows } from "./TransactionDetailsRows";
import { TagOptionContent } from "./TransactionFormParts";
import { SHEET_CHIP_CLASS, SHEET_TRIGGER_CLASS, SheetAmount, SheetGroup, SheetRow, SheetToggleChip, type SheetToggleOption } from "./TransactionSheet";
import { isTeamEndpoint, TEAM_ENDPOINT } from "./teamTransfer";
import type { TransactionDetailsController } from "./useTransactionDetails";
import { useTransferEndpoints, type EndpointOption } from "./useTransferEndpoints";
import { WalletEndpointContent } from "./WalletEndpoint";
import type { useTransferForm } from "./useTransferForm";

const STATUS_OPTIONS: [SheetToggleOption<"paid" | "pending">, SheetToggleOption<"paid" | "pending">] = [
    { value: "paid", label: "Pago", dotClassName: "bg-emerald-400" },
    { value: "pending", label: "Pendente", dotClassName: "bg-amber-300" },
];

interface TagOption extends ComboboxOptionBase { tag: Tag }

const selectedContent = (option: EndpointOption) =>
    option.person ? (
        <span className="flex min-w-0 items-center gap-2">
            <BeneficiaryAvatar beneficiary={{ name: option.person.name, avatarImage: option.person.avatarImage, avatarColor: null }} className={`h-7 w-7 shrink-0 ${option.person.isTeam ? "rounded-md" : "rounded-full"}`} />
            <span className="truncate">{option.label}</span>
        </span>
    ) : (
        <WalletEndpointContent option={option} />
    );
const optionContent = (option: EndpointOption) => (
    <span className="flex min-w-0 items-center justify-between gap-3">
        {selectedContent(option)}
        <span className="shrink-0 font-mono text-xs text-white/40">{option.meta}</span>
    </span>
);
const CHEVRON = <span aria-hidden="true">›</span>;

/** "Hoje, 26/12" ou "18/12/2026". */
function formatChipDate(value: string) {
    const [year, month, day] = value.split("-");
    if (value === getLocalDateFromOffset(0)) return `Hoje, ${day}/${month}`;
    if (value === getLocalDateFromOffset(-1)) return `Ontem, ${day}/${month}`;
    return `${day}/${month}/${year}`;
}

/** Saldo (só em telas largas) e "›" no fim da linha; travado, sobra o saldo. */
function RowIndicator({ meta, locked }: { meta?: string; locked: boolean }) {
    return (
        <span className="ml-3 flex shrink-0 gap-2 font-mono text-xs text-white/40">
            {meta ? <span className="hidden sm:inline">{meta}</span> : null}
            {locked ? null : CHEVRON}
        </span>
    );
}

interface TransferFieldsProps {
    form: ReturnType<typeof useTransferForm>;
    details: TransactionDetailsController;
    disabled: boolean;
    detailsDisabled: boolean;
    /** Há erro na tela: marca a ponta que falta. */
    invalid: boolean;
    /** Já gravada, falta só anotação e anexos. */
    saved: boolean;
    submitting: boolean;
}

export function TransferFields({ form, details, disabled, detailsDisabled, invalid, saved, submitting }: TransferFieldsProps) {
    const { from, to, hasTeam } = useTransferEndpoints({ wallets: form.sourceWallets, sourceId: form.sourceWalletId, isEditing: form.isEditing });
    const tagOptions = useMemo<TagOption[]>(() => form.tags.filter((tag) => tag.isActive || form.selectedTagIds.includes(tag.id)).map((tag) => ({ id: tag.id, label: tag.name, searchText: tag.name, tag })), [form.selectedTagIds, form.tags]);
    // Vindo da equipe, o lançamento é feito no formulário da divisão: status e "Mais" não seguem para lá.
    const fromTeam = form.sourceWalletId === TEAM_ENDPOINT;
    const paying = isTeamEndpoint(form.destinationWalletId);
    const memberId = paying ? form.destinationWalletId : !fromTeam && isTeamEndpoint(form.sourceWalletId) ? form.sourceWalletId : null;
    const memberName = memberId ? [...from, ...to].find((option) => option.id === memberId)?.label.split(" ")[0] : undefined;
    // Mostra o título que será usado se a descrição ficar em branco.
    const descriptionPlaceholder = memberName ? (paying ? `Repasse para ${memberName}` : `Reembolso de ${memberName}`) : "Opcional";

    const source = from.find((option) => option.id === form.sourceWalletId);
    const destination = to.find((option) => option.id === form.destinationWalletId);
    const missingDestination = invalid && !destination;
    const searchPlaceholder = hasTeam ? "Buscar carteira ou membro…" : "Buscar carteira…";
    const filesStatus = details.stagedFiles.length === 0 ? undefined : submitting ? { label: "enviando…" } : saved ? { label: "Não enviado", error: true } : undefined;

    return (
        <div className="flex flex-col gap-3.5">
            <section>
                <SheetAmount value={form.amountInput} onChange={form.setAmountInput} disabled={disabled} />
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    {fromTeam ? null : <SheetToggleChip label="Status" options={STATUS_OPTIONS} value={form.status === "pending" ? "pending" : "paid"} onChange={form.setStatus} disabled={disabled} />}
                    <DateField hideLabel chip formatValue={formatChipDate} triggerClassName={SHEET_CHIP_CLASS} value={form.date} onChange={form.setDate} onOffset={form.setDateOffset} disabled={disabled} />
                </div>
            </section>

            <SheetGroup title="De onde para onde">
                <SheetRow label="Sai de">
                    <SingleSelectCombobox hideLabel label="Sai de" triggerClassName={SHEET_TRIGGER_CLASS} value={form.sourceWalletId} placeholder="Selecione a origem" searchPlaceholder={searchPlaceholder} emptyMessage="Nenhuma carteira encontrada." options={from} onChange={form.setSourceWalletId} renderOptionContent={optionContent} renderSelectedContent={selectedContent} indicator={<RowIndicator meta={saved ? undefined : source?.meta} locked={disabled} />} disabled={disabled} />
                </SheetRow>
                <SheetRow label="Entra em" invalid={missingDestination}>
                    <SingleSelectCombobox hideLabel label="Entra em" triggerClassName={SHEET_TRIGGER_CLASS} value={form.destinationWalletId ?? ""} placeholder={to.length === 0 ? "Cadastre outra carteira" : "Selecione o destino"} searchPlaceholder={searchPlaceholder} emptyMessage="Nenhuma carteira encontrada." options={to} onChange={form.setDestinationWalletId} renderOptionContent={optionContent} renderSelectedContent={selectedContent} indicator={missingDestination ? <span className="ml-3 shrink-0 text-xs text-red-300">Obrigatório</span> : <RowIndicator meta={saved ? undefined : destination?.meta} locked={disabled} />} disabled={disabled} />
                </SheetRow>
            </SheetGroup>

            <SheetGroup title="O quê">
                <SheetRow label="Descrição">
                    <input aria-label="Descrição" className="min-h-12 w-full bg-transparent text-sm text-white outline-none placeholder:text-white/40 disabled:cursor-not-allowed disabled:text-white/60" placeholder={descriptionPlaceholder} value={form.description} onChange={(event) => form.setDescription(event.target.value)} disabled={disabled} maxLength={160} />
                </SheetRow>
            </SheetGroup>

            {fromTeam ? null : (
                <SheetGroup title="Mais">
                    <SheetRow label="Tags">
                        <MultiSelectCombobox hideLabel label="Tags" triggerClassName={SHEET_TRIGGER_CLASS} values={form.selectedTagIds} placeholder="Nenhuma tag" emptyMessage="Nenhuma tag cadastrada." options={tagOptions} onChange={form.setSelectedTagIds} renderOptionContent={(option) => <TagOptionContent option={option} />} renderSelectedSummary={(selected) => selected.map((option) => option.label).join(" · ")} indicator={<span className="ml-3 shrink-0 text-xs text-white/40">{disabled ? null : CHEVRON}</span>} disabled={disabled} />
                    </SheetRow>
                    <TransactionDetailsRows details={details} disabled={detailsDisabled} filesStatus={filesStatus} />
                </SheetGroup>
            )}
        </div>
    );
}
