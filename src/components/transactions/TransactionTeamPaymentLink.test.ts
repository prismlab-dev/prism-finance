import { describe, expect, it } from "vitest";
import type { TeamExpenseEntry, TeamShareClaim } from "../../context/teamTypes";
import { findTeamEntryOfPayment } from "./TransactionTeamPaymentLink";

const claim = { payerId: "dono", groupId: "g1", memberId: "eu", paymentTransactionId: "pessoal-1" } as TeamShareClaim;
const entry = (kind: TeamExpenseEntry["kind"]) => ({ transactionId: "equipe-1", groupId: "g1", payerId: "dono", kind, date: "2026-10-05" }) as TeamExpenseEntry;

describe("findTeamEntryOfPayment", () => {
    it.each(["expense", "income"] as const)("acha a entrada da equipe (%s) ligada à transação pessoal", (kind) => {
        expect(findTeamEntryOfPayment({ claims: [claim], expenses: [entry(kind)] }, "pessoal-1", "eu")?.transactionId).toBe("equipe-1");
    });

    it("parcela: abre a ocorrência do mês da transação pessoal, não a mais recente", () => {
        const abril = { ...entry("expense"), transactionId: "equipe-abr", date: "2026-04-05" };
        const marco = { ...entry("expense"), transactionId: "equipe-mar", date: "2026-03-05" };
        const view = { claims: [claim], expenses: [abril, marco] };
        expect(findTeamEntryOfPayment(view, "pessoal-1", "eu", "2026-03-20")?.transactionId).toBe("equipe-mar");
        expect(findTeamEntryOfPayment(view, "pessoal-1", "eu", "2026-02-27")?.transactionId).toBe("equipe-mar");
    });

    it("ignora acertos e avisos de outro membro", () => {
        expect(findTeamEntryOfPayment({ claims: [claim], expenses: [entry("settlement")] }, "pessoal-1", "eu")).toBeUndefined();
        expect(findTeamEntryOfPayment({ claims: [claim], expenses: [entry("income")] }, "pessoal-1", "outro")).toBeUndefined();
    });
});
