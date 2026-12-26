import { describe, expect, it } from "vitest";
import { NO_WALLET_ID, type Transaction, type Wallet } from "../context/FinanceContext";
import type { PluggyTransaction } from "./pluggyImport";
import { findExisting, findPlanned } from "./pluggyReview";
import { findOwnTransfers } from "./pluggyTransfers";

const wallets = [{ id: "inter", name: "Inter", isActive: true }, { id: "nu", name: "Nubank", isActive: true }, { id: "c6", name: "C6", isActive: true }] as Wallet[];
const saved = (over: Partial<Transaction>) =>
    ({ id: "s", type: "income", value: 300, date: "2026-12-10", inWallet: "nu", destinationWalletId: null, creditCardId: null, status: "paid", description: "Pix recebido", ...over }) as Transaction;
const row = (over = {}) => ({ index: 0, date: "2026-12-10", amount: -300, description: "Pix enviado", sameOwner: false, ...over });
const bank = (over: Partial<PluggyTransaction> = {}): PluggyTransaction => ({ id: "b", date: "2026-12-10T12:00:00.000Z", description: "Pix recebido", amount: 300, type: "CREDIT", status: "POSTED", ...over });
const find = (over: Partial<Parameters<typeof findOwnTransfers>[0]> = {}) =>
    findOwnTransfers({ rows: [row()], walletId: "inter", transactions: [], others: [], wallets, ownName: "Daniel Frizzatti", ...over }).get(0) ?? null;

describe("transferência entre carteiras", () => {
    it("acha a outra ponta em outra conta do Open Finance", () => {
        expect(find({ others: [{ walletId: "nu", items: [bank()] }] })).toEqual({ walletId: "nu", replaces: null });
        expect(find({ others: [{ walletId: "", items: [bank()] }] })).toEqual({ walletId: NO_WALLET_ID, replaces: null });
        for (const other of [bank({ amount: 299 }), bank({ type: "DEBIT", amount: -300 }), bank({ date: "2026-12-13T12:00:00.000Z" }), bank({ description: "Salário" })]) {
            expect(find({ others: [{ walletId: "nu", items: [other] }] })).toBeNull();
        }
    });

    it("substitui a ponta que já entrou como receita, e só uma vez", () => {
        expect(find({ transactions: [saved({})], others: [{ walletId: "nu", items: [bank()] }] })).toMatchObject({ walletId: "nu", replaces: { id: "s" } });
        expect(find({ transactions: [saved({ inWallet: "inter" })] })).toBeNull();
        expect(find({ transactions: [saved({ status: "pending" })] })).toBeNull();
        const both = findOwnTransfers({ rows: [row(), row({ index: 1 })], walletId: "inter", transactions: [saved({})], others: [], wallets, ownName: "" });
        expect([...both.keys()]).toEqual([0]);
    });

    it("sem a outra ponta, reconhece pelo dono e sugere a carteira só se o texto disser", () => {
        expect(find({ rows: [row({ description: "Pix enviado DANIEL G FRIZZATTI" })] })).toEqual({ walletId: NO_WALLET_ID, replaces: null });
        expect(find({ rows: [row({ description: "Pix enviado Daniel Frizzatti Nubank" })] })?.walletId).toBe("nu");
        expect(find({ rows: [row({ sameOwner: true })] })).not.toBeNull();
        expect(find({ rows: [row({ description: "Pix enviado Daniel Souza" })] })).toBeNull();
        expect(find()).toBeNull();
    });

    it("completa a transferência que tinha ido para fora do app", () => {
        const outside = saved({ type: "transfer", inWallet: "nu", destinationWalletId: null, description: "Guardar" });
        expect(find({ rows: [row({ amount: 300, description: "Pix recebido" })], transactions: [outside] })).toMatchObject({ walletId: "nu", replaces: { id: "s" } });
        expect(find({ rows: [row()], transactions: [outside] })).toBeNull();
        expect(find({ rows: [row({ amount: 300, description: "Pix recebido" })], transactions: [{ ...outside, destinationWalletId: "c6" }] })).toBeNull();
    });

    it("a transferência gravada cobre as duas carteiras e a prevista é quitada", () => {
        const transfer = saved({ type: "transfer", inWallet: "inter", destinationWalletId: "nu" });
        expect(findExisting([row({ amount: 300 })], [transfer], "nu").size).toBe(1);
        expect(findExisting([row({ amount: 300 })], [transfer], "inter").size).toBe(0);
        expect(findPlanned([row()], [{ ...transfer, status: "pending" }], "inter").size).toBe(1);
    });
});
