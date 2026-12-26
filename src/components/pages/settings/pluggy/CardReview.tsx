import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useFinance } from "../../../../context/FinanceContext";
import { formatCurrency } from "../../../../lib/formatters";
import { getLocalDateFromOffset } from "../../../../lib/localDate";
import type { PluggyAccount } from "../../../../lib/pluggyImport";
import { suggestCategoryId } from "../../../../lib/pluggyReview";
import { buildCardItems, type CardItem, type CardSource } from "../../../../lib/pluggySeries";
import { loadPluggyTransactions } from "../../../../supabase/finance/pluggyService";
import { CategoryPathLabel } from "../../../common/CategoryPathLabel";
import { Button } from "../../../ui/Button";
import { SettingsFeedback } from "../SettingsSection";
import { CategorySelect } from "./CategorySelect";
import { ImportRow, ImportSection } from "./ImportRow";
import { Note, ReviewColumns } from "./ReviewColumns";

interface CardReviewProps {
    account: PluggyAccount;
    cardId: string;
    from: string;
    header: ReactNode;
    onImported: (date: string) => void;
}

/** Três cobranças mensais cabem aqui; é o histórico usado para reconhecer fixas. */
const HISTORY_DAYS = 100;

const SECTIONS: { title: string; aside: string; has: (item: CardItem) => boolean }[] = [
    { title: "Parceladas", aside: "entram como uma compra só", has: (item) => item.kind === "installment" && !item.existing },
    { title: "Fixas mensais", aside: "repetem todo mês", has: (item) => item.kind === "recurring" },
    { title: "Já previstas", aside: "confirma a cobrança, sem duplicar", has: (item) => item.kind === "planned" },
    { title: "Novas", aside: "categoria sugerida", has: (item) => item.kind === "single" && !item.existing },
    { title: "Possíveis duplicadas", aside: "ficam de fora até você ligar", has: (item) => item.existing !== null },
];

const shortDate = (date: string) => date.split("-").reverse().join("/");

function detailOf(item: CardItem): string | undefined {
    const parts: string[] = [];
    if (item.existing) parts.push(`parece com "${item.existing.title}", de ${shortDate(item.existing.date)}`);
    if (item.installments) {
        const { first, count } = item.installments;
        parts.push(first === count ? `parcela ${count} de ${count}` : `parcelas ${first} a ${count} de ${count}`);
    }
    if (item.kind === "recurring") {
        parts.push(`todo dia ${Number(item.date.slice(8))}`);
        if (item.drafts.length > 1) parts.push(`mais ${item.drafts.length - 1} anterior`);
    }
    if (item.planned) parts.push(`prevista ${formatCurrency(Math.abs(item.planned.value))}: ${item.planned.description}`);
    return parts.join(" · ") || undefined;
}

export function CardReview({ account, cardId, from, header, onImported }: CardReviewProps) {
    const { finance, transactions, categories, creditCards, addTransaction, updateTransaction } = useFinance();
    // Congelado na busca: depois de importar, os próprios lançamentos mudariam os grupos.
    const [source, setSource] = useState<CardSource | null>(null);
    const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
    const [asSingle, setAsSingle] = useState<ReadonlySet<string>>(new Set());
    const [chosen, setChosen] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);

    useEffect(() => {
        let cancelled = false;
        const historyStart = getLocalDateFromOffset(-HISTORY_DAYS);
        loadPluggyTransactions(account.id, from < historyStart ? from : historyStart)
            .then((items) => {
                const card = creditCards.find((item) => item.id === cardId);
                if (cancelled || !card || !finance) return;
                setSource({ items, from, card, transactions, invoices: finance.creditCardInvoices, groups: finance.transactionGroups });
            })
            .catch((error) => {
                if (!cancelled) setFeedback({ type: "error", message: error instanceof Error ? error.message : "Não foi possível buscar as compras." });
            });
        return () => {
            cancelled = true;
        };
        // Refazer a busca a cada mudança nos dados atrapalharia a própria importação.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [account.id, cardId, from]);

    const review = useMemo(() => (source ? buildCardItems(source, asSingle) : null), [asSingle, source]);
    const items = review?.items ?? [];
    const suggestions = useMemo(
        () => Object.fromEntries((review?.items ?? []).map((item) => [item.id, suggestCategoryId({ date: item.date, amount: item.amount, description: item.title }, source!.transactions, categories)])),
        [categories, review, source],
    );

    const isOn = (item: CardItem) => (item.existing === null) !== flipped.has(item.id);
    const categoryOf = (item: CardItem) => chosen[item.title] ?? suggestions[item.id] ?? "";
    const selected = done ? [] : items.filter(isOn);
    const selectedOf = (kind: CardItem["kind"]) => selected.filter((item) => item.kind === kind).length;
    const leftOut = items.filter((item) => item.existing && !isOn(item)).length;

    const importSelected = async () => {
        setBusy(true);
        let imported = 0;
        let failure = "";
        for (const item of selected) {
            try {
                if (item.planned) await updateTransaction({ transaction: item.planned, draft: { commitment: "posted", amount: Math.abs(item.amount), date: item.date }, scope: "single" });
                for (const draft of item.drafts) await addTransaction({ ...draft, categoryId: categoryOf(item) || null });
                imported++;
            } catch (error) {
                failure = error instanceof Error ? error.message : "erro desconhecido";
            }
        }
        setBusy(false);
        setDone(true);
        setFeedback(
            failure
                ? { type: "error", message: `${imported} de ${selected.length} importadas. Último erro: ${failure}` }
                : { type: "success", message: `${imported} compras importadas.` },
        );
        if (imported > 0) onImported(getLocalDateFromOffset(0));
    };

    const toggle = (id: string) => {
        const next = new Set(flipped);
        if (!next.delete(id)) next.add(id);
        setFlipped(next);
    };

    const categoryCell = (item: CardItem) => {
        if (item.planned) return <span className="text-sm text-white/55"><CategoryPathLabel category={item.planned.category} /></span>;
        const select = <CategorySelect categories={categories} amount={item.amount} value={categoryOf(item)} onChange={(id) => setChosen((current) => ({ ...current, [item.title]: id }))} />;
        if (item.kind !== "recurring") return select;
        return (
            <div className="space-y-1">
                {select}
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setAsSingle((current) => new Set(current).add(item.id))}>
                    Não é fixa
                </Button>
            </div>
        );
    };

    const emptyMessage = () => {
        const received = source!.items.filter((item) => item.date.slice(0, 10) >= from);
        if (received.length === 0) return `O banco não mandou nenhum lançamento desde ${shortDate(from)}. Tente uma data mais antiga.`;
        const credits = received.filter((item) => item.type === "CREDIT").length;
        const paid = review!.paid;
        const imported = received.length - credits - paid;
        return `Nenhuma compra nova: o banco mandou ${received.length} lançamentos, sendo ${credits} pagamentos ou estornos e ${imported} já importados${paid > 0 ? ` e ${paid} compras de fatura já paga (reverta o pagamento para incluir)` : ""}.`;
    };

    const plural = (count: number, one: string, many: string) => count > 0 && `${count} ${count === 1 ? one : many}`;

    return (
        <ReviewColumns
            header={header}
            busy={busy}
            done={done}
            count={selected.length}
            hint="Só compras. Pagamento de fatura fica de fora."
            onConfirm={() => void importSelected()}
            summary={
                <>
                    <Note
                        label="Entram"
                        lines={[
                            plural(selectedOf("single"), "compra", "compras"),
                            plural(selectedOf("installment"), "parcelada", "parceladas"),
                            plural(selectedOf("recurring"), "fixa mensal", "fixas mensais"),
                            plural(selectedOf("planned"), "prevista confirmada", "previstas confirmadas"),
                        ]}
                    />
                    <Note label="Ficam de fora" lines={[!done && plural(leftOut, "já lançada", "já lançadas"), !done && (review?.paid ?? 0) > 0 && `${review!.paid} de fatura já paga`]} />
                </>
            }
        >
            <SettingsFeedback feedback={feedback} />
            {!review && !feedback ? <p role="status" className="text-sm text-white/60">Buscando compras...</p> : null}
            {review && items.length < 1 ? <p className="text-sm text-white/60">{emptyMessage()}</p> : null}
            {done
                ? null
                : SECTIONS.map(({ title, aside, has }) => {
                      const list = items.filter(has);
                      return list.length < 1 ? null : (
                          <ImportSection key={title} title={title} aside={aside}>
                              {list.map((item) => (
                                  <ImportRow
                                      key={item.id}
                                      title={item.title}
                                      date={item.date}
                                      detail={detailOf(item)}
                                      amount={item.amount}
                                      checked={isOn(item)}
                                      disabled={busy}
                                      onToggle={() => toggle(item.id)}
                                      category={categoryCell(item)}
                                  />
                              ))}
                          </ImportSection>
                      );
                  })}
        </ReviewColumns>
    );
}
