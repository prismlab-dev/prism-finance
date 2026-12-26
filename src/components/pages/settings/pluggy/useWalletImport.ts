import { useEffect, useMemo, useRef, useState } from "react";
import { useFinance, useFinanceActions } from "../../../../context/FinanceContext";
import type { Transaction } from "../../../../context/FinanceContext";
import { createId } from "../../../../context/finance/helpers";
import { useTeam } from "../../../../context/team/TeamContext";
import type { TeamMember } from "../../../../context/teamTypes";
import { useTeamTransfer } from "../../../transactions/useTeamTransfer";
import { describeStatementImportError } from "../../../../context/finance/statementImport/errors";
import { reviewStatementImport } from "../../../../context/finance/statementImport/reviewStatementImport";
import type { StatementImportPreview, StatementImportRow, StatementRowStatus } from "../../../../context/finance/statementImport/types";
import { toPluggyStatementRows, type PluggyAccount } from "../../../../lib/pluggyImport";
import { findExisting, findPlanned, findTeamMember, suggestCategoryId } from "../../../../lib/pluggyReview";
import { isFinanceRevisionConflictError } from "../../../../supabase/finance";
import { loadPluggyTransactions } from "../../../../supabase/finance/pluggyService";

export type RowKind = "new" | "team" | "planned" | "duplicate" | "deleted" | "imported";

export interface WalletRow extends StatementImportRow {
    index: number;
    kind: RowKind;
    status: StatementRowStatus;
    match: { title: string; date: string } | null;
    planned: Transaction | null;
    existing: Transaction | null;
    member: TeamMember | null;
}

type Feedback = { type: "error" | "success" | "info"; message: string } | null;

const startsOn = (kind: RowKind) => kind === "new" || kind === "planned" || kind === "team";

export function useWalletImport(account: PluggyAccount, walletId: string, from: string) {
    const { user, transactions, categories, updateTransaction, setTransactionStatus } = useFinance();
    const { team } = useTeam();
    // Cada acerto quita partes em cima do anterior: a gravação precisa da versão mais nova.
    const teamTransfer = useRef(useTeamTransfer());
    teamTransfer.current = useTeamTransfer();
    const { previewStatementImport, importStatement } = useFinanceActions();
    const [checked, setChecked] = useState<{ rows: StatementImportRow[]; preview: StatementImportPreview } | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [feedback, setFeedback] = useState<Feedback>(null);
    const [flipped, setFlipped] = useState<ReadonlySet<number>>(new Set());
    const [chosen, setChosen] = useState<Record<number, string>>({});
    const [plain, setPlain] = useState<ReadonlySet<number>>(new Set());

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setChecked(null);
        setFlipped(new Set());
        setChosen({});
        setPlain(new Set());
        loadPluggyTransactions(account.id, from)
            .then(async (items) => {
                const rows = toPluggyStatementRows(items);
                const preview = rows.length > 0 ? await previewStatementImport(walletId, rows) : { revision: 0, rows: [] };
                if (!cancelled) setChecked({ rows, preview });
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
    }, [account.id, attempt, from, previewStatementImport, walletId]);

    // Classificação congelada na conferência: depois de importar, o próprio livro mudaria os grupos.
    const rows = useMemo<WalletRow[]>(() => {
        if (!checked) return [];
        const { byStatus } = reviewStatementImport(checked.rows, checked.preview, new Set());
        const all = Object.values(byStatus).flat().sort((a, b) => b.date.localeCompare(a.date) || a.index - b.index);
        // O servidor já marca como duplicada o pendente de valor idêntico: esse também é um previsto.
        const planned = findPlanned(all.filter((row) => row.status === "new" || row.match?.isPending), transactions, walletId);
        const fresh = all.filter((row) => row.status === "new" && !planned.has(row.index));
        const existing = findExisting(fresh, transactions, walletId);
        const others = team?.members.filter((member) => member.uid !== user?.uid) ?? [];
        return all.map((row) => {
            const same = existing.get(row.index) ?? null;
            const member = row.status === "new" && !same && !planned.has(row.index) && !plain.has(row.index) ? findTeamMember(row.description, others) : null;
            const kind: RowKind = planned.has(row.index) ? "planned" : same || row.status === "possible_duplicate" ? "duplicate" : member ? "team" : row.status;
            return {
                ...row,
                planned: planned.get(row.index) ?? null,
                existing: same,
                match: same ? { title: same.description, date: same.date, isPending: false } : row.match,
                member,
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
            const toImport = rows.filter((row) => row.kind !== "planned" && row.kind !== "team" && isOn(row));
            const toSettle = rows.filter((row) => row.kind === "team" && isOn(row));
            const toPay = rows.filter((row) => row.planned && isOn(row));
            let imported = 0;

            if (toImport.length > 0) {
                // Já importadas seguem na lista para o servidor numerar as repetidas do mesmo jeito.
                // Linha nova que não vai entrar fica fora do envio; senão o servidor a gravaria.
                const sent = rows.filter((row) => row.kind !== "planned" && row.kind !== "team" && (row.status !== "new" || isOn(row))).sort((a, b) => a.index - b.index);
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

            const parts = [toSettle.length > 0 ? `${toSettle.length} acertos de equipe` : "", imported > 0 ? `${imported} importadas` : "", toPay.length > 0 ? `${toPay.length} previstas marcadas como pagas` : ""];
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

    return { treatAsPlain, rows, loading, busy, done, feedback, categories, isOn, toggle, categoryOf, chooseCategory, confirm };
}
