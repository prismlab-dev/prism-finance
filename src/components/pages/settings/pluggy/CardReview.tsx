import { useEffect, useState, type ReactNode } from "react";
import { useFinance } from "../../../../context/FinanceContext";
import { getLocalDateFromOffset } from "../../../../lib/localDate";
import { buildPluggyDrafts, type PluggyAccount } from "../../../../lib/pluggyImport";
import { findExistingOnCard, isInPaidInvoice, suggestCategoryId } from "../../../../lib/pluggyReview";
import { loadPluggyTransactions } from "../../../../supabase/finance/pluggyService";
import { SettingsFeedback } from "../SettingsSection";
import { CategorySelect } from "./CategorySelect";
import { ImportRow, ImportSection } from "./ImportRow";
import { Note, ReviewColumns } from "./ReviewColumns";

type Draft = ReturnType<typeof buildPluggyDrafts>[number];

interface CardReviewProps {
    account: PluggyAccount;
    cardId: string;
    from: string;
    header: ReactNode;
    onImported: (date: string) => void;
}

export function CardReview({ account, cardId, from, header, onImported }: CardReviewProps) {
    const { finance, transactions, categories, creditCards, creditCardInvoices, addTransaction } = useFinance();
    const [drafts, setDrafts] = useState<Draft[] | null>(null);
    const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
    const [matches, setMatches] = useState<ReadonlyMap<string, string>>(new Map());
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [received, setReceived] = useState({ total: 0, credits: 0, imported: 0, paid: 0 });
    const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
    const selected = done ? [] : (drafts?.filter((draft) => !skipped.has(draft.id!)) ?? []);

    useEffect(() => {
        let cancelled = false;
        setDrafts(null);
        setSkipped(new Set());
        loadPluggyTransactions(account.id, from)
            .then((items) => {
                const existingIds = new Set(finance?.transactions.map((item) => item.id));
                const card = creditCards.find((item) => item.id === cardId);
                const fresh = buildPluggyDrafts(account, items, cardId, existingIds);
                const open = fresh.filter((draft) => !card || !isInPaidInvoice(draft.date!, card, creditCardInvoices));
                const found = open.map((draft) => ({
                    ...draft,
                    categoryId: suggestCategoryId({ date: draft.date!, amount: draft.value!, description: draft.description! }, transactions, categories) || null,
                }));
                if (cancelled) return;
                setReceived({
                    total: items.length,
                    credits: items.filter((item) => item.type === "CREDIT").length,
                    imported: items.filter((item) => existingIds.has(item.id)).length,
                    paid: fresh.length - open.length,
                });
                const same = findExistingOnCard(found.map((draft, index) => ({ index, date: draft.date!, amount: draft.value!, description: draft.description! })), transactions, cardId);
                const described = new Map([...same].map(([index, item]) => [found[index].id!, `parece com "${item.description}", de ${item.date.split("-").reverse().join("/")}`]));
                setMatches(described);
                setSkipped(new Set(described.keys()));
                setDrafts(found);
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

    const importSelected = async () => {
        setBusy(true);
        let imported = 0;
        let failure = "";
        for (const draft of selected) {
            try {
                await addTransaction(draft);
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
        const next = new Set(skipped);
        if (!next.delete(id)) next.add(id);
        setSkipped(next);
    };

    const chooseCategory = (description: string, categoryId: string) =>
        setDrafts((current) => current?.map((draft) => (draft.description === description ? { ...draft, categoryId } : draft)) ?? null);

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
                    <Note label="Entram" lines={[selected.length > 0 && `${selected.length} compras`]} />
                    <Note label="Ficam de fora" lines={[!done && matches.size > 0 && `${matches.size} já lançadas`, !done && received.paid > 0 && `${received.paid} de fatura já paga`]} />
                </>
            }
        >
            <SettingsFeedback feedback={feedback} />
            {!drafts && !feedback ? <p role="status" className="text-sm text-white/60">Buscando compras...</p> : null}
            {drafts && drafts.length < 1 ? <p className="text-sm text-white/60">
                    {received.total === 0
                        ? `O banco não mandou nenhum lançamento desde ${from.split("-").reverse().join("/")}. Tente uma data mais antiga.`
                        : `Nenhuma compra nova: o banco mandou ${received.total} lançamentos, sendo ${received.credits} pagamentos ou estornos e ${received.imported} já importados${received.paid > 0 ? ` e ${received.paid} compras de fatura já paga (reverta o pagamento para incluir)` : ""}.`}
                </p> : null}
            {drafts && !done
                ? [
                      { title: "Novas", aside: "categoria sugerida", list: drafts.filter((draft) => !matches.has(draft.id!)) },
                      { title: "Possíveis duplicadas", aside: "ficam de fora até você ligar", list: drafts.filter((draft) => matches.has(draft.id!)) },
                  ].map(({ title, aside, list }) =>
                      list.length < 1 ? null : (
                          <ImportSection key={title} title={title} aside={aside}>
                              {list.map((draft) => (
                                  <ImportRow
                                      key={draft.id}
                                      title={draft.description!}
                                      date={draft.date!}
                                      detail={matches.get(draft.id!)}
                                      amount={draft.value!}
                                      checked={!skipped.has(draft.id!)}
                                      disabled={busy}
                                      onToggle={() => toggle(draft.id!)}
                                      category={<CategorySelect categories={categories} amount={draft.value!} value={draft.categoryId ?? ""} onChange={(id) => chooseCategory(draft.description!, id)} />}
                                  />
                              ))}
                          </ImportSection>
                      ),
                  )
                : null}
        </ReviewColumns>
    );
}
