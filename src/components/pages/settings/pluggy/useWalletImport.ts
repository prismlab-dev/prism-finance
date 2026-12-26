import { useEffect, useMemo, useRef, useState } from "react";
import { NO_WALLET_ID, useFinance, useFinanceActions } from "../../../../context/FinanceContext";
import type { Transaction } from "../../../../context/FinanceContext";
import { createId } from "../../../../context/finance/helpers";
import { useTeam } from "../../../../context/team/TeamContext";
import type { TeamMember } from "../../../../context/teamTypes";
import { useTeamTransfer } from "../../../transactions/useTeamTransfer";
import { describeStatementImportError } from "../../../../context/finance/statementImport/errors";
import { reviewStatementImport } from "../../../../context/finance/statementImport/reviewStatementImport";
import type { StatementImportPreview, StatementImportRow, StatementRowStatus } from "../../../../context/finance/statementImport/types";
import { isPostedPluggyItem, toPluggyStatementRows, type PluggyAccount } from "../../../../lib/pluggyImport";
import { findExisting, findPlanned, findTeamMember, suggestCategoryId } from "../../../../lib/pluggyReview";
import { findOwnTransfers, type OtherAccount, type OwnTransfer } from "../../../../lib/pluggyTransfers";
import { isFinanceRevisionConflictError } from "../../../../supabase/finance";
import { loadPluggyTransactions } from "../../../../supabase/finance/pluggyService";

export type RowKind = "new" | "transfer" | "team" | "planned" | "duplicate" | "deleted" | "imported";

export interface WalletRow extends StatementImportRow {
    index: number;
    kind: RowKind;
    status: StatementRowStatus;
    match: { title: string; date: string } | null;
    planned: Transaction | null;
    existing: Transaction | null;
    member: TeamMember | null;
    transfer: OwnTransfer | null;
}

type Feedback = { type: "error" | "success" | "info"; message: string } | null;

const startsOn = (kind: RowKind) => kind === "new" || kind === "planned" || kind === "team" || kind === "transfer";

/** Entram por outro caminho, não pela importação de extrato do servidor. */
const isStatementKind = (kind: RowKind) => kind !== "planned" && kind !== "team" && kind !== "transfer";

const shiftDay = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export function useWalletImport(account: PluggyAccount, walletId: string, from: string, otherAccounts: { id: string; walletId: string }[]) {
    const { user, profile, wallets, transactions, categories, addTransaction, updateTransaction, setTransactionStatus, deleteTransaction } = useFinance();
    const { team } = useTeam();
    // Cada acerto quita partes em cima do anterior: a gravação precisa da versão mais nova.
    const teamTransfer = useRef(useTeamTransfer());
    teamTransfer.current = useTeamTransfer();
    const { previewStatementImport, importStatement } = useFinanceActions();
    const [checked, setChecked] = useState<{ rows: StatementImportRow[]; sameOwner: boolean[]; others: OtherAccount[]; preview: StatementImportPreview } | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [feedback, setFeedback] = useState<Feedback>(null);
    const [flipped, setFlipped] = useState<ReadonlySet<number>>(new Set());
    const [chosen, setChosen] = useState<Record<number, string>>({});
    const [plain, setPlain] = useState<ReadonlySet<number>>(new Set());
    const [otherWallet, setOtherWallet] = useState<Record<number, string>>({});

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setChecked(null);
        setFlipped(new Set());
        setChosen({});
        setPlain(new Set());
        setOtherWallet({});
        // A outra ponta de uma transferência; sem ela, a conferência segue normalmente.
        const loadOthers = Promise.all(
            otherAccounts
                .filter((other) => other.walletId !== walletId)
                .map(async (other) => ({ walletId: other.walletId, items: await loadPluggyTransactions(other.id, shiftDay(from, -1)).catch(() => []) })),
        );
        Promise.all([loadPluggyTransactions(account.id, from), loadOthers])
            .then(async ([items, others]) => {
                const rows = toPluggyStatementRows(items);
                const sameOwner = items.filter(isPostedPluggyItem).map((item) => item.sameOwner === true);
                const preview = rows.length > 0 ? await previewStatementImport(walletId, rows) : { revision: 0, rows: [] };
                if (!cancelled) setChecked({ rows, sameOwner, others, preview });
            })
            .catch((error) => {
                if (!cancelled) setFeedback({ type: "error", message: describeStatementImportError(error) });
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // `otherAccounts` nasce a cada render; as contas não mudam com o modal aberto.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [account.id, attempt, from, previewStatementImport, walletId]);

    // Classificação congelada na conferência: depois de importar, o próprio livro mudaria os grupos.
    const rows = useMemo<WalletRow[]>(() => {
        if (!checked) return [];
        const { byStatus } = reviewStatementImport(checked.rows, checked.preview, new Set());
        const all = Object.values(byStatus).flat().sort((a, b) => b.date.localeCompare(a.date) || a.index - b.index);
        // O servidor já marca como duplicada o pendente de valor idêntico: esse também é um previsto.
        const planned = findPlanned(all.filter((row) => row.status === "new" || row.match?.isPending), transactions, walletId);
        // A apagada pode ter dado lugar a uma transferência.
        const existing = findExisting(all.filter((row) => (row.status === "new" || row.status === "deleted") && !planned.has(row.index)), transactions, walletId);
        const transfers = findOwnTransfers({
            rows: all.filter((row) => row.status === "new" && !planned.has(row.index) && !existing.has(row.index) && !plain.has(row.index)).map((row) => ({ ...row, sameOwner: checked.sameOwner[row.index] })),
            walletId, transactions, wallets, others: checked.others, ownName: profile?.displayName ?? user?.displayName ?? "",
        });
        const others = team?.members.filter((member) => member.uid !== user?.uid) ?? [];
        return all.map((row) => {
            const same = existing.get(row.index) ?? null;
            const transfer = transfers.get(row.index) ?? null;
            const member = !transfer && row.status === "new" && !same && !planned.has(row.index) && !plain.has(row.index) ? findTeamMember(row.description, others) : null;
            const kind: RowKind = planned.has(row.index) ? "planned" : same || row.status === "possible_duplicate" ? "duplicate" : transfer ? "transfer" : member ? "team" : row.status;
            return {
                ...row,
                planned: planned.get(row.index) ?? null,
                existing: same,
                match: same ? { title: same.description, date: same.date, isPending: false } : row.match,
                member,
                transfer,
                kind,
            };
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [checked, plain, team, walletId]);

    const suggestions = useMemo(
        () => Object.fromEntries(rows.map((row) => [row.index, suggestCategoryId(row, transactions, categories)])),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [rows],
    );

    const otherWalletOf = (row: WalletRow) => otherWallet[row.index] ?? row.transfer?.walletId ?? NO_WALLET_ID;
    const isOn = (row: WalletRow) => row.kind !== "imported" && startsOn(row.kind) !== flipped.has(row.index);
    const categoryOf = (row: WalletRow) => chosen[row.index] ?? suggestions[row.index] ?? "";

    const toggle = (index: number) => {
        const next = new Set(flipped);
        if (!next.delete(index)) next.add(index);
        setFlipped(next);
    };

    /** A escolha vale para todos os lançamentos com o mesmo texto do banco. */
    const chooseCategory = (row: WalletRow, categoryId: string) => {
        setChosen((current) => ({
            ...current,
            ...Object.fromEntries(rows.filter((item) => item.description === row.description).map((item) => [item.index, categoryId])),
        }));
    };

    const confirm = async (): Promise<boolean> => {
        if (!checked || busy) return false;
        setBusy(true);
        setFeedback(null);
        try {
            const toImport = rows.filter((row) => isStatementKind(row.kind) && isOn(row));
            const toSettle = rows.filter((row) => row.kind === "team" && isOn(row));
            const toTransfer = rows.filter((row) => row.kind === "transfer" && isOn(row));
            const toPay = rows.filter((row) => row.planned && isOn(row));
            let imported = 0;

            if (toImport.length > 0) {
                // Já importadas seguem na lista para o servidor numerar as repetidas do mesmo jeito.
                // Linha nova que não vai entrar fica fora do envio; senão o servidor a gravaria.
                const sent = rows.filter((row) => isStatementKind(row.kind) && (row.status !== "new" || isOn(row))).sort((a, b) => a.index - b.index);
                const result = await importStatement({
                    walletId,
                    fileName: `Open Finance · ${account.name}`,
                    revision: checked.preview.revision,
                    rows: sent.map((row) => ({ date: row.date, amount: row.amount, description: row.description, category_id: categoryOf(row) || undefined })),
                    chosenRows: new Set(sent.flatMap((row, position) => (row.status !== "new" && row.status !== "imported" && isOn(row) ? [position] : []))),
                });
                imported = result.imported;
            }

            for (const row of toPay) {
                const planned = row.planned!;
                if (Math.abs(Math.abs(planned.value) - Math.abs(row.amount)) >= 0.005) {
                    await updateTransaction({ transaction: planned, draft: { amount: Math.abs(row.amount) }, scope: "single" });
                }
                await setTransactionStatus(planned, "paid", row.date);
            }

            for (const row of toTransfer) {
                const other = otherWalletOf(row);
                await addTransaction({
                    id: createId("tx"),
                    type: "transfer",
                    value: Math.abs(row.amount),
                    date: row.date,
                    inWallet: row.amount < 0 ? walletId : other,
                    destinationWalletId: row.amount < 0 ? other : walletId,
                    paymentMethod: "wallet",
                    description: row.description,
                    status: "paid",
                    transactionMode: "single",
                });
                // Outra carteira escolhida: a despesa ou receita achada não é a outra ponta.
                if (row.transfer?.replaces && row.transfer.walletId === other) await deleteTransaction(row.transfer.replaces);
            }

            for (const row of toSettle) {
                await teamTransfer.current({
                    team: team!,
                    memberId: row.member!.uid,
                    direction: row.amount < 0 ? "pay" : "receive",
                    amount: Math.abs(row.amount),
                    walletId,
                    date: row.date,
                    status: "paid",
                    title: row.description,
                    tagIds: [],
                    transactionId: createId("tx"),
                });
                await new Promise((resolve) => setTimeout(resolve, 0));
            }

            const parts = [toTransfer.length > 0 ? `${toTransfer.length} ${toTransfer.length === 1 ? "transferência" : "transferências"}` : "", toSettle.length > 0 ? `${toSettle.length} acertos de equipe` : "", imported > 0 ? `${imported} importadas` : "", toPay.length > 0 ? `${toPay.length} previstas marcadas como pagas` : ""];
            setFeedback({ type: "success", message: `${parts.filter(Boolean).join(" e ") || "Nada novo entrou"}.` });
            setDone(true);
            return true;
        } catch (error) {
            if (isFinanceRevisionConflictError(error)) {
                setFeedback({ type: "info", message: "Seus dados mudaram enquanto você conferia, e nada foi importado. Refiz a conferência." });
                setAttempt((value) => value + 1);
            } else {
                setFeedback({ type: "error", message: describeStatementImportError(error) });
            }
            return false;
        } finally {
            setBusy(false);
        }
    };

    const treatAsPlain = (index: number) => setPlain((current) => new Set(current).add(index));

    /** Vale também para os de mesmo texto que ainda não têm carteira. */
    const chooseOtherWallet = (row: WalletRow, id: string) => {
        const same = rows.filter((item) => item.index === row.index || (item.kind === "transfer" && item.description === row.description && otherWalletOf(item) === NO_WALLET_ID));
        setOtherWallet((current) => ({ ...current, ...Object.fromEntries(same.map((item) => [item.index, id])) }));
    };

    return { otherWalletOf, chooseOtherWallet, wallets, treatAsPlain, rows, loading, busy, done, feedback, categories, isOn, toggle, categoryOf, chooseCategory, confirm };
}
