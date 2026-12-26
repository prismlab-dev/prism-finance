import { describe, expect, it } from "vitest";
import type { Category, CreditCard, CreditCardInvoice, Transaction } from "../context/FinanceContext";
import { findExisting, findExistingOnCard, findPlanned, findTeamMember, isInPaidInvoice, suggestCategoryId } from "./pluggyReview";

const category = (id: string, name: string) => ({ id, name, type: "expense", isActive: true }) as Category;
const transaction = (over: Partial<Transaction>) =>
    ({ id: "t", type: "expense", value: -50, date: "2026-12-10", inWallet: "w", creditCardId: null, status: "paid", description: "", categoryId: null, ...over }) as Transaction;
const row = { index: 0, date: "2026-12-12", amount: -92.3, description: "Débito automático CPFL Energia" };

describe("conferência do Open Finance", () => {
    it("sugere pelo histórico, depois pelo nome da categoria", () => {
        const categories = [category("c1", "Energia"), category("c2", "Casa")];
        expect(suggestCategoryId(row, [transaction({ description: "CPFL", categoryId: "c2" })], categories)).toBe("c2");
        expect(suggestCategoryId(row, [], categories)).toBe("c1");
        expect(suggestCategoryId({ ...row, description: "JM Comércio" }, [], categories)).toBe("");
    });

    it("acha o que já foi lançado, mesmo ignorado, e reconhece a equipe", () => {
        const ignored = transaction({ id: "i", type: "income", value: 1746, status: "cancelled", description: "Fernando" });
        const pix = { index: 0, date: "2026-12-10", amount: 1746, description: "Pix recebido de Fernando Frizzatti Goncalves" };
        expect(findExisting([pix], [ignored], "w").get(0)?.id).toBe("i");
        const members = [{ uid: "f", displayName: "Fernando Goncalves" }, { uid: "d", displayName: "Daniel Frizzatti" }];
        expect(findTeamMember(pix.description, members)?.uid).toBe("f");
        expect(findTeamMember("Compra Fernando Goncalves", members)).toBeNull();
    });

    it("no cartão acha a compra já lançada", () => {
        const manual = transaction({ id: "m", creditCardId: "c", value: -92.3, date: "2026-12-11", description: "Luz" });
        expect(findExistingOnCard([row], [manual], "c").get(0)?.id).toBe("m");
        expect(findExistingOnCard([row], [manual], "outro").size).toBe(0);
    });

    it("casa com o pendente parecido, e só com ele", () => {
        const planned = transaction({ id: "p", status: "pending", value: -95, description: "Energia" });
        expect(findPlanned([row], [planned], "w").get(0)?.id).toBe("p");
        expect(findPlanned([row], [{ ...planned, description: "Aluguel" }], "w").size).toBe(0);
        expect(findPlanned([row], [{ ...planned, status: "paid" }], "w").size).toBe(0);
    });
});

describe("isInPaidInvoice", () => {
    const card = { id: "card", closingDay: 1, dueDay: 7 } as CreditCard;
    const invoices = [{ creditCardId: "card", cycleKey: "2026-12", paidAmount: 10 }] as CreditCardInvoice[];

    it("barra só a compra do ciclo que já tem pagamento", () => {
        expect(isInPaidInvoice("2026-11-15", card, invoices)).toBe(true);
        expect(isInPaidInvoice("2026-12-15", card, invoices)).toBe(false);
    });
});
