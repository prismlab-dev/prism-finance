import { describe, expect, it } from "vitest";
import type { CreditCardInvoice, Transaction } from "../context/FinanceContext";
import type { FinanceSnapshot } from "../context/finance/domainTypes";
import { fixtureCard, fixtureSnapshot } from "../context/finance/financeTestFixtures";
import { updateTransactionSeriesSnapshot } from "../context/finance/transactionSeries/updateTransactionSeriesSnapshot";
import { materializeSeriesHorizon } from "../context/finance/recurrence/materializeSeriesHorizon";
import { toTransactionList } from "../context/finance/transactionList";
import { createTransactionSnapshot } from "../context/finance/transactionCreation/createTransactionSnapshot";
import { buildCardItems, type CardSource } from "./pluggySeries";
import type { PluggyTransaction } from "./pluggyImport";

// Cartão de teste: fecha dia 10, vence dia 17.
const buy = (id: string, date: string, description: string, amount = 50, over: Partial<PluggyTransaction> = {}): PluggyTransaction => ({
    id, date: `${date}T00:00:00.000Z`, description, amount, type: "DEBIT", status: "PENDING", ...over,
});
const empty = () => fixtureSnapshot([], []);
const listOf = (snapshot: FinanceSnapshot) =>
    toTransactionList(snapshot.transactions, snapshot.transactionGroups, snapshot.categories, snapshot.beneficiaries, snapshot.tags, snapshot.transactionTags) as Transaction[];
const source = (items: PluggyTransaction[], snapshot = empty(), over: Partial<CardSource> = {}): CardSource => ({
    items, from: "2026-01-01", card: fixtureCard, invoices: snapshot.creditCardInvoices, groups: snapshot.transactionGroups, transactions: listOf(snapshot), ...over,
});
const save = (snapshot: FinanceSnapshot, { items }: ReturnType<typeof buildCardItems>) =>
    items.flatMap((item) => item.drafts).reduce((current, draft) => createTransactionSnapshot(current, draft, { userId: "u", now: "2026-04-20T12:00:00.000Z" }), snapshot);
const paidInvoice = (cycleKey: string) => ({ id: `invoice-${fixtureCard.id}-${cycleKey}`, creditCardId: fixtureCard.id, cycleKey, paidAmount: 10 }) as CreditCardInvoice;

const mercado = [
    buy("m1", "2026-04-05", "MERCADOLIVRE*MERCA01/04", 50.02),
    buy("m2", "2026-04-30", "MERCADOLIVRE*MERCA02/04"),
    buy("m3", "2026-05-31", "MERCADOLIVRE*MERCA03/04"),
    buy("m4", "2026-06-30", "MERCADOLIVRE*MERCA04/04"),
];

describe("parceladas do cartão", () => {
    it("junta as parcelas numa compra só, uma por fatura, e não repete na próxima importação", () => {
        const found = buildCardItems(source(mercado));
        expect(found.items).toMatchObject([{ kind: "installment", title: "MERCADOLIVRE*MERCA", existing: null, installments: { first: 1, count: 4 } }]);

        const saved = save(empty(), found);
        expect(saved.transactionGroups).toMatchObject([{ transactionMode: "installment", installmentCount: 4, totalAmount: 200.02 }]);
        expect(saved.transactions.map((item) => [item.id, item.installmentNumber, item.amount, item.invoiceId?.slice(-7), item.status, item.commitment])).toEqual([
            ["m1", 1, 50.02, "2026-04", "pending", "posted"],
            ["m2", 2, 50, "2026-05", "pending", "posted"],
            ["m3", 3, 50, "2026-06", "pending", "posted"],
            ["m4", 4, 50, "2026-07", "pending", "posted"],
        ]);
        expect(buildCardItems(source(mercado, saved)).items).toEqual([]);
    });

    it("entra no meio: cria as que faltam e pula as de fatura paga", () => {
        const rows = [buy("a", "2026-03-05", "Loja X", 50, { installmentNumber: 3, totalInstallments: 6 })];
        const found = buildCardItems(source(rows, empty(), { invoices: [paidInvoice("2026-03")] }));
        expect(found.items[0].installments).toEqual({ first: 4, count: 6 });

        const saved = save(empty(), found);
        expect(saved.transactions.map((item) => [item.installmentNumber, item.invoiceId?.slice(-7)])).toEqual([[4, "2026-04"], [5, "2026-05"], [6, "2026-06"]]);
        expect(saved.transactionGroups[0]).toMatchObject({ installmentCount: 6, totalAmount: 150 });
        expect(saved.transactionGroups[0].removedInstallments).toHaveLength(3);
        expect(buildCardItems(source(rows, saved)).items).toEqual([]);
    });

    it("conta a fatura pela parcela quando o banco repete a data da compra", () => {
        const rows = [buy("a", "2026-01-05", "Loja X", 50, { installmentNumber: 3, totalInstallments: 3, purchaseDate: "2026-01-05T00:00:00.000Z" })];
        expect(buildCardItems(source(rows)).items[0].drafts[0].invoiceId).toContain("2026-03");
    });

    it("reconhece a série que já existe, mesmo com outro nome, e separa duas compras iguais", () => {
        const manual = createTransactionSnapshot(empty(), {
            id: "x", type: "spending", value: -200, date: "2026-04-05", description: "Fone", transactionMode: "installment", installmentCount: 4,
            paymentMethod: "credit_card", creditCardId: fixtureCard.id, status: "pending",
        });
        expect(buildCardItems(source(mercado, manual)).items).toMatchObject([{ kind: "installment", existing: { title: "Fone" } }]);

        const twice = [...mercado, ...mercado.map((item) => ({ ...item, id: `${item.id}-b` }))];
        expect(buildCardItems(source(twice, manual)).items.map((item) => Boolean(item.existing))).toEqual([true, false]);
    });

    it("não confunde a data no texto com parcela", () => {
        expect(buildCardItems(source([buy("a", "2026-12-10", "Padaria 10/12")])).items).toMatchObject([{ kind: "single", title: "Padaria 10/12" }]);
    });
});

describe("fixas e avulsas do cartão", () => {
    const netflix = [buy("n1", "2026-03-12", "NETFLIX.COM", 55), buy("n2", "2026-04-12", "NETFLIX.COM", 55)];

    it("vira fixa mensal a partir da cobrança mais recente, e a seguinte confirma a prevista", () => {
        const found = buildCardItems(source(netflix, empty(), { from: "2026-04-01" }));
        expect(found.items).toMatchObject([{ id: "n2", kind: "recurring", existing: null }]);

        const saved = save(empty(), found);
        expect(saved.transactions).toMatchObject([{ occurrenceNumber: 1, commitment: "posted", amount: 55, status: "pending" }]);
        expect(buildCardItems(source(netflix, saved)).items.map((item) => item.id)).toEqual(["n1"]);

        const ahead = materializeSeriesHorizon(saved, "2026-04-20");
        const [next] = buildCardItems(source([buy("n3", "2026-05-13", "NETFLIX.COM", 57)], ahead)).items;
        expect(next).toMatchObject({ kind: "planned", planned: { occurrenceNumber: 2, date: "2026-05-12" }, drafts: [] });

        const confirmed = updateTransactionSeriesSnapshot({
            snapshot: ahead, transactionId: next.planned!.id, draft: { commitment: "posted", amount: 57, date: next.date }, scope: "single", now: "2026-05-14T12:00:00.000Z",
        }).snapshot;
        expect(confirmed.transactions.find((item) => item.id === next.planned!.id)).toMatchObject({ commitment: "posted", amount: 57, scheduledDate: "2026-05-13" });
        expect(confirmed.transactions).toHaveLength(ahead.transactions.length);
    });

    it("respeita a escolha por gasto único e não inventa fixa", () => {
        expect(buildCardItems(source(netflix), new Set(["n2"])).items.find((item) => item.id === "n2")?.kind).toBe("single");
        const uber = [buy("u1", "2026-03-12", "UBER"), buy("u2", "2026-03-20", "UBER"), buy("u3", "2026-04-12", "UBER")];
        expect(buildCardItems(source(uber)).items.every((item) => item.kind === "single")).toBe(true);
    });

    it("avulsa entra como lançada, duplicada é apontada e fatura paga fica de fora", () => {
        const rows = [buy("a", "2026-04-15", "Padaria"), buy("p", "2026-03-05", "Antiga"), buy("credito", "2026-04-15", "Pagamento", -50, { type: "CREDIT" })];
        const found = buildCardItems(source(rows, empty(), { invoices: [paidInvoice("2026-03")] }));
        expect(found.paid).toBe(1);
        const saved = save(empty(), found);
        expect(saved.transactions).toMatchObject([{ id: "a", status: "pending", commitment: "posted" }]);
        expect(buildCardItems(source([buy("outro", "2026-04-16", "PADARIA SP")], saved)).items).toMatchObject([{ kind: "single", existing: { title: "Padaria" } }]);
    });
});
