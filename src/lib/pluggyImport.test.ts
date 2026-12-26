import { describe, expect, it } from "vitest";
import { fixtureCard, fixtureSnapshot } from "../context/finance/financeTestFixtures";
import { createTransactionSnapshot } from "../context/finance/transactionCreation/createTransactionSnapshot";
import { buildPluggyDrafts, extractPluggyItemIds, pluggyBankName, suggestPluggyTarget, toPluggyStatementRows, type PluggyAccount, type PluggyTransaction } from "./pluggyImport";

const bank: PluggyAccount = { id: "a", type: "BANK", name: "Conta", number: "1", balance: 0 };
const card: PluggyAccount = { ...bank, type: "CREDIT" };
const item = (id: string, over: Partial<PluggyTransaction> = {}): PluggyTransaction => ({
    id, date: "2026-12-10T00:00:00.000Z", description: id, amount: -50, type: "DEBIT", status: "POSTED", ...over,
});

describe("buildPluggyDrafts", () => {
    it("ignora pendentes e já importadas e acerta o sinal", () => {
        const drafts = buildPluggyDrafts(bank, [item("a"), item("b", { status: "PENDING" }), item("c"), item("d", { type: "CREDIT", amount: 80 })], "w1", new Set(["c"]));
        expect(drafts.map((draft) => [draft.id, draft.type, draft.value, draft.date, draft.inWallet])).toEqual([
            ["a", "spending", -50, "2026-12-10", "w1"],
            ["d", "income", 80, "2026-12-10", "w1"],
        ]);
    });

    it("no cartão importa só compras", () => {
        const drafts = buildPluggyDrafts(card, [item("a", { amount: 50, status: "PENDING" }), item("pagamento", { type: "CREDIT", amount: -50 })], "c1", new Set());
        expect(drafts).toMatchObject([{ id: "a", value: -50, paymentMethod: "credit_card", creditCardId: "c1" }]);
    });

    it("a compra de cartão passa pela criação do app e entra na fatura", () => {
        const [draft] = buildPluggyDrafts(card, [item("a", { amount: 50 })], fixtureCard.id, new Set());
        const created = createTransactionSnapshot(fixtureSnapshot([], []), draft, { userId: "u" });
        expect(created.transactions[0]).toMatchObject({ status: "pending", commitment: "posted" });
        expect(created.creditCardInvoices[0].totalAmount).toBe(50);
    });
});

describe("apoio à importação", () => {
    it("sugere pelo nome do banco e não chuta em empate", () => {
        const account = { ...bank, name: "Conta Corrente", bank: "Nubank" };
        expect(suggestPluggyTarget(account, [{ id: "1", name: "Inter" }, { id: "2", name: "Nubank" }])).toBe("2");
        expect(suggestPluggyTarget(account, [{ id: "1", name: "Nubank PF" }, { id: "2", name: "Nubank PJ" }])).toBe("");
    });

    it("reconhece o banco escrito junto ou separado", () => {
        const account = { ...bank, name: "C6 BANK", bank: "MeuPluggy" };
        expect(suggestPluggyTarget(account, [{ id: "1", name: "CDI" }, { id: "2", name: "C6Bank" }])).toBe("2");
        expect(pluggyBankName(account)).toBe("C6 BANK");
    });

    it("extrai os IDs do texto colado e monta as linhas do extrato", () => {
        const a = "11111111-1111-1111-1111-111111111111";
        const b = "22222222-2222-2222-2222-222222222222";
        expect(extractPluggyItemIds(`Inter ${a}\nNubank ${b.toUpperCase()} ${a}`, b)).toEqual([a]);
        expect(toPluggyStatementRows([item("x"), item("y", { status: "PENDING" })])).toEqual([{ date: "2026-12-10", amount: -50, description: "x" }]);
    });
});
