import { describe, expect, it } from "vitest";
import { resolveTeamErrorMessage } from "./teamLabels";

describe("resolveTeamErrorMessage", () => {
    it("traduz o erro de convite expirado retornado pelo PostgREST", () => {
        expect(resolveTeamErrorMessage({
            code: "P0001",
            message: "TEAM_INVITE_INVALID_OR_EXPIRED",
            details: null,
            hint: null,
        })).toBe("Esse código não existe, já foi usado ou expirou. Peça um novo ao admin da equipe.");
    });
});
