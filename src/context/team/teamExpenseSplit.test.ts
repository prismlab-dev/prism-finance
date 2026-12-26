import { describe, expect, it } from "vitest";
import { buildTeamSplit, keepFormerMemberShares, splitCents } from "./teamExpenseSplit";

describe("splitCents", () => {
    it("distribui o resto em centavos e soma o total", () => {
        expect(splitCents(0.02, [1, 1, 1])).toEqual([0.01, 0.01, 0]);
        expect(splitCents(100, [1, 1, 1])).toEqual([33.34, 33.33, 33.33]);
        expect(splitCents(10, [33.33, 33.33, 33.34])).toEqual([3.33, 3.33, 3.34]);
        expect(splitCents(0.05, [10, 30])).toEqual([0.01, 0.04]);
    });
});

describe("keepFormerMemberShares", () => {
    it("mantém a parte e a confirmação do ex-membro na posição original", () => {
        const saved = [{ memberId: "a", value: 0 }, { memberId: "ex", value: 0, paidAt: "2026-01-01" }, { memberId: "b", value: 0 }];
        expect(keepFormerMemberShares([{ memberId: "a", value: 0 }, { memberId: "b", value: 0 }, { memberId: "c", value: 0 }], saved, ["a", "b", "c"]))
            .toEqual([{ memberId: "a", value: 0 }, { memberId: "ex", value: 0, paidAt: "2026-01-01" }, { memberId: "b", value: 0 }, { memberId: "c", value: 0 }]);
    });
});

describe("buildTeamSplit", () => {
    const base = { teamId: "t", categoryId: null, total: 90 };

    it("divide igualmente sem valores", () => {
        expect(buildTeamSplit({ ...base, mode: "equal", members: [{ memberId: "a", value: 7 }, { memberId: "b", value: 0 }] }))
            .toEqual({ teamExpense: { kind: "expense", teamId: "t", mode: "equal", shares: [{ memberId: "a", value: 0 }, { memberId: "b", value: 0 }], categoryId: null } });
    });

    it("exige 100% e soma exata no valor fixo", () => {
        expect(buildTeamSplit({ ...base, mode: "percent", members: [{ memberId: "a", value: 60 }] })).toHaveProperty("error");
        expect(buildTeamSplit({ ...base, mode: "fixed", members: [{ memberId: "a", value: 45 }, { memberId: "b", value: 44.99 }] })).toHaveProperty("error");
        expect(buildTeamSplit({ ...base, mode: "fixed", members: [{ memberId: "a", value: 45 }, { memberId: "b", value: 45 }] })).toHaveProperty("teamExpense");
    });

    it("custo 100% da equipe não divide entre membros", () => {
        expect(buildTeamSplit({ ...base, mode: "team", members: [] })).toEqual({ teamExpense: { kind: "expense", teamId: "t", mode: "team", shares: [], categoryId: null } });
    });
});
