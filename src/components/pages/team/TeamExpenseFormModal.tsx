import { useCallback, useState } from "react";
import { useFinanceActions, useFinanceBeneficiaries, useFinanceSession, useFinanceTransactionGroups, type Transaction, type TransactionDraft, type TransactionMode, type TransactionStatus } from "../../../context/FinanceContext";
import type { TeamSplitMode } from "../../../context/finance/teamExpense";
import { createId } from "../../../context/finance/helpers";
import { resolveCreditCardInvoiceCycle } from "../../../context/finance/invoiceCycles";
import { useModal } from "../../../context/ModalContext";
import { findTeamBeneficiary, syncedTeamBeneficiary, teamBeneficiaryId } from "../../../context/team/teamBeneficiary";
import { buildTeamSplit, keepFormerMemberShares } from "../../../context/team/teamExpenseSplit";
import type { TeamShareStatus } from "../../../context/team/teamShareStatus";
import type { TeamShareClaim, TeamSummary } from "../../../context/teamTypes";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { getLocalDateFromOffset, getLocalTodayDate, parseDateOnlyToLocalDate } from "../../../lib/localDate";
import { cancelTeamShareClaim } from "../../../supabase/team";
import { AddTransactionModal } from "../../modal/AddTransaction";
import { ModalStructure } from "../../modal/ModalStructure";
import { REGISTRY_MODAL_WIDTH, RegistryModal } from "../../modal/RegistryModal";
import { DateField } from "../../transactions/DateField";
import { customInstallmentAmounts, NO_INSTALLMENT_OVERRIDES, type InstallmentOverrides } from "../../transactions/installmentPreview";
import { TransactionModeField } from "../../transactions/TransactionModeField";
import { SHEET_CHIP_CLASS, SheetAmount, SheetToggleChip, sheetSaveHint, type SheetToggleOption } from "../../transactions/TransactionSheet";
import { CardLimitImpact, WalletImpact } from "../../transactions/TransactionSummaryPanel";
import { useInstallmentPlan } from "../../transactions/useInstallmentPlan";
import { useTransactionDetails } from "../../transactions/useTransactionDetails";
import { TeamExpenseExtras, TeamExpenseFields } from "./TeamExpenseFields";
import { TeamExpensePreview } from "./TeamExpensePreview";
import { TeamExpenseSettlements } from "./TeamExpenseSettlements";
import { TeamInstallmentList } from "./TeamInstallmentList";
import { TeamShareClaimReview } from "./TeamShareClaimReview";
import { TeamSplitFields, type TeamSplitMemberState } from "./TeamSplitFields";
import { parseSplitValue, previewShares, splitRemainder } from "./teamSplitPreview";
import { useTeamCategories } from "./useTeamCategories";
import { useTeamExpenseOptions } from "./useTeamExpenseOptions";

type StatusOptions = [SheetToggleOption<TransactionStatus>, SheetToggleOption<TransactionStatus>];
const statusOptions = (paidLabel: string): StatusOptions => [
    { value: "paid", label: paidLabel, dotClassName: "bg-emerald-400" },
    { value: "pending", label: "Pendente", dotClassName: "bg-amber-300" },
];
const STATUS_CHIP_OPTIONS = { expense: statusOptions("Pago"), income: statusOptions("Recebido") };

function formatAmount(value: number): string {
    return formatCurrencyFromDigits(String(Math.round(Math.abs(value) * 100)));
}

interface TeamExpenseFormModalProps {
    team: TeamSummary;
    onSaved: () => void;
    /** Despesa minha já criada: o modal edita a mesma transação pessoal. */
    transaction?: Transaction;
    /** Status que a equipe vê (no cartão difere do pessoal, que segue a fatura). */
    teamStatus?: string;
    /** Partes desta despesa e se já foram acertadas (só na edição). */
    shareStatus?: TeamShareStatus[];
    /** Receita: recebi na minha carteira e repasso as partes. Na edição vem do vínculo salvo. */
    kind?: "expense" | "income";
    /** Valores já digitados em outro formulário (aba de transferência). */
    prefill?: { amount: number; date: string; walletId: string; title: string };
}

/**
 * Despesa paga ou receita recebida por mim e dividida com a equipe. Fica no meu livro
 * pessoal (saldo/fatura) já com a divisão.
 */
export function TeamExpenseFormModal({ team, onSaved, transaction, teamStatus, shareStatus, kind: kindProp = "expense", prefill }: TeamExpenseFormModalProps) {
    const { closeModal, openModal } = useModal();
    const { addTransaction, addBeneficiary, updateTransaction } = useFinanceActions();
    const beneficiaries = useFinanceBeneficiaries();
    const groups = useFinanceTransactionGroups();
    const existing = transaction ? groups.find((group) => group.id === transaction.groupId)?.teamExpense : undefined;
    const existingExpense = existing?.kind === "expense" || existing?.kind === "income" ? existing : undefined;
    // Parte que já veio paga pela confirmação salva; desfazer no formulário precisa vencer o status do banco.
    const kind = existingExpense?.kind ?? kindProp;
    const isIncome = kind === "income";
    const existingPaidAt = (memberId: string) => Boolean(existingExpense?.shares.find((share) => share.memberId === memberId)?.paidAt);
    const { categories, loading: categoriesLoading } = useTeamCategories(team);
    const [amountInput, setAmountInput] = useState(transaction ? formatAmount(transaction.value) : prefill?.amount ? formatAmount(prefill.amount) : "");
    const [status, setStatus] = useState<TransactionStatus>(teamStatus === "pending" || (!teamStatus && transaction?.status === "pending") ? "pending" : "paid");
    const [date, setDate] = useState(transaction?.date ?? prefill?.date ?? getLocalTodayDate());
    const [paymentChoice, setPaymentChoice] = useState(transaction ? (transaction.creditCardId ? `card:${transaction.creditCardId}` : `wallet:${transaction.inWallet}`) : prefill ? `wallet:${prefill.walletId}` : "");
    const [categoryChoice, setCategoryChoice] = useState(existingExpense?.categoryId ?? "");
    const [title, setTitle] = useState(transaction?.description ?? prefill?.title ?? "");
    const [note, setNote] = useState(existingExpense?.note ?? "");
    const { user } = useFinanceSession();
    // Id fixo desde a abertura: a anotação pessoal é gravada nessa mesma transação.
    const [transactionId] = useState(() => transaction?.id ?? createId("tx"));
    // Anexos da transação; a anotação é a própria observação da equipe.
    const details = useTransactionDetails({ transactionId, userId: user?.uid, loadExisting: Boolean(transaction) });
    const [mode, setMode] = useState<TeamSplitMode>(existingExpense?.mode ?? "equal");
    const [split, setSplit] = useState<Record<string, TeamSplitMemberState>>(() =>
        Object.fromEntries(team.members.map((member) => {
            const share = existingExpense?.shares.find((item) => item.memberId === member.uid);
            if (!existingExpense) return [member.uid, { included: member.role !== "viewer", value: "" }];
            return [member.uid, { included: Boolean(share), value: share?.value ? share.value.toLocaleString("pt-BR", { minimumFractionDigits: existingExpense.mode === "fixed" ? 2 : 0 }) : "", paidAt: share?.paidAt, settledAmount: share?.settledAmount }];
        })),
    );
    // Tipo só se escolhe na criação; na edição a transação segue o grupo salvo.
    const [transactionMode, setTransactionMode] = useState<TransactionMode>("single");
    const [installmentCountInput, setInstallmentCountInput] = useState("2");
    const [recurrenceCountInput, setRecurrenceCountInput] = useState("");
    const [installmentOverrides, setInstallmentOverrides] = useState<InstallmentOverrides>(NO_INSTALLMENT_OVERRIDES);
    const [error, setError] = useState("");
    // Avisos recusados agora; somem do modal sem esperar a equipe recarregar.
    const [rejectedClaims, setRejectedClaims] = useState<ReadonlySet<string>>(new Set());
    const [reviewingMemberId, setReviewingMemberId] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const { paymentOptions, categoryOptions, paymentId, categoryId, targetId, card, wallet } = useTeamExpenseOptions({ categories, kind, paymentChoice, categoryChoice });
    const amount = parseCurrencyDigitsToNumber(extractCurrencyDigits(amountInput));
    // Quem divide, como vai ser gravado (ex-membros incluídos): vale para a prévia e para salvar.
    const members = keepFormerMemberShares(
        team.members
            .filter((member) => split[member.uid]?.included)
            .map((member) => ({
                memberId: member.uid,
                value: parseSplitValue(split[member.uid]?.value ?? ""),
                paidAt: split[member.uid]?.paidAt,
                settledAmount: split[member.uid]?.settledAmount,
            })),
        existingExpense?.shares ?? [],
        team.members.map((member) => member.uid),
    );
    const shares = previewShares(members, amount, mode);

    const setTotalAmount = useCallback((value: number) => setAmountInput(formatAmount(value)), []);
    const installmentPlan = useInstallmentPlan({
        enabled: !transaction && transactionMode === "installment",
        amount,
        countInput: installmentCountInput,
        // No cartão a lista anda por fatura, a partir da que recebe a compra.
        startDate: card ? resolveCreditCardInvoiceCycle(date, card.closingDay, card.dueDay).dueDate : date,
        showDay: false,
        disabled: submitting,
        overrides: installmentOverrides,
        setOverrides: setInstallmentOverrides,
        setTotalAmount,
    });

    const handleSubmit = async () => {
        if (submitting) return;
        if (amount <= 0) return setError("Informe um valor maior que zero.");
        if (!paymentId) return setError(isIncome ? "Escolha a carteira em que o dinheiro entrou." : "Escolha a carteira ou o cartão que pagou.");
        if (!title.trim()) return setError(isIncome ? "Descreva a receita." : "Descreva a despesa.");

        // Confirmados agora só viram quitação depois que o reembolso (ou repasse) for lançado na carteira.
        const received = (shareStatus ?? []).filter((share) => split[share.memberId]?.paidAt && !existingPaidAt(share.memberId));
        const isReceived = (memberId: string) => received.some((share) => share.memberId === memberId);
        const toSave = members.map((member) => (isReceived(member.memberId) ? { memberId: member.memberId, value: member.value } : member));
        const built = buildTeamSplit({ teamId: team.id, kind, mode, categoryId: categoryId || null, note, total: amount, members: toSave });
        if ("error" in built) return setError(built.error);

        setSubmitting(true);
        setError("");
        try {
            const existingBeneficiary = findTeamBeneficiary(beneficiaries, team);
            const syncedBeneficiary = syncedTeamBeneficiary(existingBeneficiary, team);
            if (syncedBeneficiary) await addBeneficiary(syncedBeneficiary);
            const teamBeneficiary = syncedBeneficiary ?? existingBeneficiary ?? { id: teamBeneficiaryId(team.id) };
            const draft: TransactionDraft = {
                id: transaction ? undefined : transactionId,
                type: isIncome ? "income" : "spending",
                value: isIncome ? amount : -amount,
                date,
                inWallet: card ? card.bankWalletId ?? "default" : targetId,
                paymentMethod: card ? "credit_card" : "wallet",
                creditCardId: card?.id ?? null,
                description: title.trim(),
                // No livro pessoal, o beneficiário é a equipe, com o nome e a foto dela.
                beneficiaryId: teamBeneficiary.id,
                // No cartão o lado pessoal segue a fatura (pendente até pagá-la); o status
                // escolhido vale só para a equipe, sem debitar a carteira duas vezes.
                status: card ? "pending" : status,
                ...(transaction ? { transactionMode: "single" as const } : {
                    transactionMode,
                    installmentCount: transactionMode === "installment" ? Number(installmentCountInput) : null,
                    installmentAmounts: transactionMode === "installment" ? customInstallmentAmounts(amount, Number(installmentCountInput), installmentOverrides) : null,
                    recurrenceRule: transactionMode === "recurring"
                        ? { frequency: "monthly" as const, interval: 1, anchorDate: date, amount, excludedDates: [], end: recurrenceCountInput ? { type: "count" as const, count: Number(recurrenceCountInput) } : { type: "never" as const } }
                        : null,
                }),
                teamExpense: card && built.teamExpense.kind === "expense" ? { ...built.teamExpense, teamStatus: status === "paid" ? "paid" : "pending" } : built.teamExpense,
            };
            // Na edição, a compra no cartão mantém o status pessoal (segue a fatura).
            if (transaction) await updateTransaction({ transaction, draft: { ...draft, status: card ? transaction.status : status }, scope: "single" });
            else await addTransaction(draft);
            // A mesma observação vira a anotação da transação no seu espaço pessoal.
            await details.commit();
            onSaved();
            // Confirmados agora: abre a receita do reembolso (despesa) ou a despesa do repasse (receita) para revisar.
            const saved = draft.teamExpense;
            if (received.length > 0 && transaction && saved && "shares" in saved) {
                const names = received.map((share) => team.members.find((member) => member.uid === share.memberId)?.displayName.split(" ")[0] ?? "membro").join(", ");
                openModal(
                    <AddTransactionModal
                        type={isIncome ? "spending" : "income"}
                        prefill={{
                            initialAmount: received.reduce((sum, share) => sum + share.amount, 0),
                            initialDescription: title.trim(),
                            initialAnnotation: isIncome ? `Repasse para ${names}` : `Reembolso de ${names}`,
                            initialBeneficiaryId: teamBeneficiary.id,
                            initialDate: getLocalTodayDate(),
                            initialStatus: "paid",
                            teamExpense: { kind: "repayment", teamId: team.id },
                        }}
                        onSaved={async () => {
                            const shares = saved.shares.map((share) => (isReceived(share.memberId)
                                ? { ...share, paidAt: split[share.memberId]?.paidAt, settledAmount: split[share.memberId]?.settledAmount }
                                : share));
                            await updateTransaction({ transaction, draft: { teamExpense: { ...saved, shares } }, scope: "single" });
                            onSaved();
                        }}
                    />,
                );
                return;
            }
            closeModal();
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : isIncome ? "Não foi possível salvar a receita." : "Não foi possível salvar a despesa.");
            setSubmitting(false);
        }
    };

    // A confirmação feita aqui ainda não foi salva: vale o que está no formulário.
    const settlementShares = shareStatus?.map((share) => ({
        ...share,
        paid: Boolean(split[share.memberId]?.paidAt) || (share.paid && !existingPaidAt(share.memberId)),
        claim: rejectedClaims.has(share.memberId) ? undefined : share.claim,
    }));
    const confirmShare = (memberId: string) => setSplit((current) => ({
        ...current,
        [memberId]: { ...(current[memberId] ?? { included: true, value: "" }), paidAt: new Date().toISOString(), settledAmount: shareStatus?.find((share) => share.memberId === memberId)?.settled || undefined },
    }));
    const rejectClaim = (claim: TeamShareClaim) => {
        setRejectedClaims((current) => new Set(current).add(claim.memberId));
        void cancelTeamShareClaim(team.id, claim).then(onSaved, () => {
            setRejectedClaims((current) => { const next = new Set(current); next.delete(claim.memberId); return next; });
            setError("Não foi possível recusar o aviso.");
        });
    };
    // Recibo do aviso aberto: no painel no desktop, abaixo da linha do membro no mobile.
    const reviewedShare = settlementShares?.find((share) => share.memberId === reviewingMemberId && share.claim && !share.paid);
    const renderReview = (className: string) => reviewedShare?.claim ? (
        <TeamShareClaimReview
            className={className}
            claim={reviewedShare.claim}
            name={team.members.find((member) => member.uid === reviewedShare.memberId)?.displayName ?? "Ex-membro"}
            photoUrl={team.members.find((member) => member.uid === reviewedShare.memberId)?.photoUrl ?? null}
            amount={reviewedShare.amount}
            onClose={() => setReviewingMemberId(null)}
            onConfirm={submitting ? undefined : () => { confirmShare(reviewedShare.memberId); setReviewingMemberId(null); }}
            onReject={submitting ? undefined : () => { if (reviewedShare.claim) rejectClaim(reviewedShare.claim); setReviewingMemberId(null); }}
        />
    ) : null;

    // Só a criação de um lançamento único e pago mexe no saldo agora.
    const walletDelta = !transaction && transactionMode === "single" && status === "paid" ? (isIncome ? amount : -amount) : 0;
    const hint = transaction ? undefined : sheetSaveHint({ mode: transactionMode, installmentCount: installmentCountInput, recurrenceCount: recurrenceCountInput, perInvoice: Boolean(card) });
    const installmentCount = installmentPlan?.preview.count ?? 0;
    const firstInvoice = card && installmentPlan?.preview.rows[0] ? parseDateOnlyToLocalDate(installmentPlan.preview.rows[0].date) : null;
    const submitLabel = transaction ? "Salvar alterações" : installmentCount ? `Salvar ${installmentCount} parcelas` : `Salvar ${isIncome ? "receita" : "despesa"}`;
    const remainder = splitRemainder(members, amount, mode);

    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <RegistryModal
                title={`${transaction ? "Editando" : "Nova"} ${isIncome ? "receita" : "despesa"} da equipe`}
                error={error}
                submitting={submitting}
                submitDisabled={categoriesLoading}
                submitLabel={submitLabel}
                hint={hint}
                onSubmit={() => void handleSubmit()}
                preview={(
                    <>
                        {renderReview("hidden shrink-0 sm:block")}
                        <TeamExpensePreview isIncome={isIncome} total={amount} mode={mode} members={team.members} shares={shares} percents={mode === "percent" ? new Map(members.map((member) => [member.memberId, member.value])) : undefined} myId={user?.uid} installments={Boolean(installmentPlan)} settlements={settlementShares} />
                        {/* Na edição o saldo e o limite já contam esta transação. */}
                        {transaction ? null : card ? <CardLimitImpact card={card} delta={amount} /> : <WalletImpact wallet={wallet} delta={walletDelta} note={status === "pending" ? "pendente: o saldo muda quando for pago" : undefined} />}
                        {installmentPlan ? <TeamInstallmentList plan={installmentPlan} perInvoice={Boolean(card)} /> : null}
                    </>
                )}
            >
                <section className="shrink-0">
                    <SheetAmount value={amountInput} onChange={(value) => setAmountInput(formatCurrencyFromDigits(extractCurrencyDigits(value)))} disabled={submitting} />
                    <div className="mt-3.5 flex flex-wrap items-center gap-2">
                        <SheetToggleChip label="Status" options={STATUS_CHIP_OPTIONS[kind]} value={status === "pending" ? "pending" : "paid"} onChange={setStatus} disabled={submitting} />
                        <DateField hideLabel chip chipPrefix={card ? "Compra em" : undefined} triggerClassName={SHEET_CHIP_CLASS} value={date} onChange={setDate} onOffset={(offset) => setDate(getLocalDateFromOffset(offset))} disabled={submitting} />
                        {/* Tipo só se escolhe na criação. */}
                        {transaction ? null : (
                            <TransactionModeField chipClassName={SHEET_CHIP_CLASS} mode={transactionMode} onModeChange={setTransactionMode} installmentCountInput={installmentCountInput} onInstallmentCountChange={setInstallmentCountInput} recurrenceCountInput={recurrenceCountInput} onRecurrenceCountChange={setRecurrenceCountInput} disabled={submitting} />
                        )}
                    </div>
                </section>

                <div className="flex shrink-0 flex-col gap-4">
                    {settlementShares?.length ? (
                        <TeamExpenseSettlements
                            // A confirmação feita aqui ainda não foi salva: vale o que está no formulário.
                            shares={settlementShares}
                            members={team.members}
                            kind={kind}
                            onReview={setReviewingMemberId}
                            reviewingMemberId={reviewedShare?.memberId ?? null}
                            review={renderReview("")}
                            confirmationOf={(memberId) => ({ paidAt: split[memberId]?.paidAt, isNew: Boolean(split[memberId]?.paidAt) && !existingPaidAt(memberId) })}
                            newlyReceived={settlementShares.filter((share) => split[share.memberId]?.paidAt && !existingPaidAt(share.memberId)).reduce((sum, share) => sum + share.amount, 0)}
                            onRevert={submitting ? undefined : (memberId) => setSplit((current) => ({
                                ...current,
                                [memberId]: { ...(current[memberId] ?? { included: true, value: "" }), paidAt: undefined, settledAmount: undefined },
                            }))}
                            onConfirm={submitting ? undefined : confirmShare}
                        />
                    ) : null}
                    <TeamExpenseFields
                        isIncome={isIncome}
                        title={title}
                        onTitleChange={setTitle}
                        categoryId={categoryId}
                        categoryOptions={categoryOptions}
                        categoriesLoading={categoriesLoading}
                        onCategoryChange={setCategoryChoice}
                        paymentId={paymentId}
                        paymentOptions={paymentOptions}
                        onPaymentChange={setPaymentChoice}
                        installmentsSummary={firstInvoice ? `${installmentCount}x, primeira na fatura de ${firstInvoice.toLocaleDateString("pt-BR", { month: "long" })}` : undefined}
                        disabled={submitting}
                    />
                    <TeamSplitFields
                        members={team.members}
                        myId={user?.uid}
                        total={amount}
                        mode={mode}
                        onModeChange={setMode}
                        state={split}
                        onStateChange={(memberId, next) => setSplit((current) => ({ ...current, [memberId]: next }))}
                        shares={shares}
                        remainder={remainder}
                        invalid={Boolean(error) && remainder !== 0}
                        disabled={submitting}
                    />
                    <TeamExpenseExtras
                        note={note}
                        onNoteChange={(value) => {
                            setNote(value);
                            details.setAnnotation(value);
                        }}
                        details={details}
                        disabled={submitting}
                    />
                </div>
            </RegistryModal>
        </ModalStructure>
    );
}
