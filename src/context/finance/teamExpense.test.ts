import { describe, expect, it } from "vitest";
import { invoiceOwnRatios, ownAmount, settleShares, type TeamExpense } from "./teamExpense";

const split: TeamExpense = { kind: "income", teamId: "t", mode: "equal", categoryId: null, shares: [{ memberId: "eu", value: 0 }, { memberId: "ryan", value: 0 }, { memberId: "luiz", value: 0 }] };

describe("ownAmount", () => {
    it("conta só a própria parte de uma entrada dividida", () => {
        expect(ownAmount(split, 420, "eu")).toBe(140);
    });
    it("zera repasse e reembolso", () => {
        expect(ownAmount({ kind: "repayment", teamId: "t" }, 140, "eu")).toBe(0);
    });
    it("mantém o valor cheio sem equipe ou no modo 100% equipe", () => {
        expect(ownAmount(undefined, 420, "eu")).toBeUndefined();
        expect(ownAmount({ ...split, mode: "team", shares: [] }, 420, "eu")).toBeUndefined();
    });
    it("zera quando quem registrou não entra na divisão", () => {
        expect(ownAmount(split, 420, "outra")).toBe(0);
    });
});

describe("settleShares", () => {
    const groups = [{ id: "g1", teamExpense: split }];
    const transaction = { id: "a", groupId: "g1", value: 420, date: "2026-12-01", status: "paid" };
    const target = { teamId: "t", userId: "eu", memberId: "ryan", kind: "income" as const, paidAt: "2026-12-24T00:00:00.000Z" };

    it("quita a parte coberta pelo valor repassado", () => {
        const [result] = settleShares([transaction], groups, { ...target, amount: 140 });
        expect(result.teamExpense.shares.map((share) => share.paidAt)).toEqual([undefined, target.paidAt, undefined]);
    });
    it("não quita parte maior que o valor", () => {
        expect(settleShares([transaction], groups, { ...target, amount: 139.99 })).toEqual([]);
    });
    it("ignora série: a confirmação vale para o grupo todo", () => {
        expect(settleShares([transaction, { ...transaction, id: "b" }], groups, { ...target, amount: 140 })).toEqual([]);
    });
});

describe("invoiceOwnRatios", () => {
    it("tira da fatura a parte dos outros nas compras divididas", () => {
        const ratios = invoiceOwnRatios([
            { invoiceId: "f1", value: 300, ownValue: 100, status: "pending" },
            { invoiceId: "f1", value: 100, status: "pending" },
            { invoiceId: "f2", value: 50, status: "pending" },
        ]);
        expect([...ratios]).toEqual([["f1", 0.5]]);
    });
});
