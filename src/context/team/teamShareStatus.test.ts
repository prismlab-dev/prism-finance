import { describe, expect, it } from "vitest";
import type { TeamExpenseEntry } from "../teamTypes";
import { buildTeamShareStatus } from "./teamShareStatus";

const base = { groupId: "g", mode: "equal" as const, title: "", status: "paid", category: null, note: null };
const expense = (id: string, date: string, payerId: string, shares: [string, number][]): TeamExpenseEntry => ({
    ...base, transactionId: id, kind: "expense", payerId, date, amount: 0, fromMemberId: null,
    shares: shares.map(([memberId, amount]) => ({ memberId, amount, paid: false, settled: 0 })),
});
const settlement = (id: string, from: string, to: string, amount: number): TeamExpenseEntry => ({
    ...base, transactionId: id, kind: "settlement", mode: null, payerId: to, fromMemberId: from, date: "2026-11-30", amount, shares: [],
});

describe("buildTeamShareStatus", () => {
    it("quita as partes da despesa mais antiga primeiro e ignora a parte de quem pagou", () => {
        const status = buildTeamShareStatus([
            expense("new", "2026-11-20", "ana", [["ana", 10], ["bia", 10]]),
            expense("old", "2026-11-01", "ana", [["ana", 30], ["bia", 30]]),
            settlement("s", "bia", "ana", 35),
        ]);
        expect(status.get("old")).toEqual([{ memberId: "bia", amount: 30, paid: true, settled: 30 }]);
        expect(status.get("new")).toEqual([{ memberId: "bia", amount: 5, paid: false, settled: 5 }]);
    });

    it("parte confirmada na despesa já conta como paga", () => {
        const entry = expense("e", "2026-11-01", "ana", [["bia", 20]]);
        entry.shares[0].paid = true;
        expect(buildTeamShareStatus([entry]).get("e")?.[0]?.paid).toBe(true);
    });

    it("acerto parcial deixa só o saldo residual em aberto", () => {
        const status = buildTeamShareStatus([expense("e", "2026-11-01", "ana", [["bia", 50]]), settlement("s", "bia", "ana", 20)]);
        expect(status.get("e")).toEqual([{ memberId: "bia", amount: 30, paid: false, settled: 20 }]);
    });

    it("parte confirmada consome o acerto que já tinha recebido", () => {
        const confirmed = expense("old", "2026-11-01", "ana", [["bia", 50]]);
        confirmed.shares[0] = { ...confirmed.shares[0], paid: true, settled: 20 };
        const status = buildTeamShareStatus([confirmed, expense("new", "2026-11-02", "ana", [["bia", 10]]), settlement("s", "bia", "ana", 20)]);
        expect(status.get("new")?.[0]).toMatchObject({ amount: 10, paid: false });
    });

    it("acerto pendente não quita a parte", () => {
        const pending = { ...settlement("s", "bia", "ana", 20), status: "pending" };
        expect(buildTeamShareStatus([expense("e", "2026-11-01", "ana", [["bia", 20]]), pending]).get("e")?.[0]?.paid).toBe(false);
    });

    it("acerto para outro credor não quita a parte", () => {
        const status = buildTeamShareStatus([expense("e", "2026-11-01", "ana", [["bia", 20]]), settlement("s", "bia", "caio", 20)]);
        expect(status.get("e")?.[0]?.paid).toBe(false);
    });
});
