import { describe, expect, it } from "vitest";
import type { SupabaseFinanceData } from "../../supabase/finance";
import { buildFinanceChangesPayload } from "../../supabase/finance/financeChanges";
import { createEmptySupabaseFinanceData } from "../../supabase/finance/financeService";
import { normalizeFinanceSnapshot, type GoalSettings } from "../financeTypes";
import { mergeSupabaseFinanceData } from "./financeSyncMerge";

const server: GoalSettings = { deductionRule: "fixed_goal", deductionGoalId: "goal-1", headerBalanceMode: "free_only" };

/** A base persisted before goals existed: no goalSettings / goalBalances keys. */
function legacyData(): SupabaseFinanceData {
    const data: Partial<SupabaseFinanceData> = { ...createEmptySupabaseFinanceData() };
    delete data.goalSettings;
    delete data.goalBalances;
    return data as SupabaseFinanceData;
}

describe("goal settings sync", () => {
    it("does not send default settings when the base predates goals", () => {
        const changes = buildFinanceChangesPayload("user", legacyData(), createEmptySupabaseFinanceData());
        expect(changes.upserts.goal_settings).toEqual([]);
    });

    it("keeps the server settings when merging over a base that predates goals", () => {
        const remote = { ...createEmptySupabaseFinanceData(), goalSettings: server };
        const merged = mergeSupabaseFinanceData({ baseData: legacyData(), remoteData: remote, targetData: createEmptySupabaseFinanceData() });
        expect(merged.goalSettings).toEqual(server);
    });

    it("merges settings per field", () => {
        const base = createEmptySupabaseFinanceData();
        const remote = { ...base, goalSettings: { ...base.goalSettings, headerBalanceMode: "free_only" as const } };
        const target = { ...base, goalSettings: { ...base.goalSettings, deductionRule: "proportional" as const } };
        const merged = mergeSupabaseFinanceData({ baseData: base, remoteData: remote, targetData: target });
        expect(merged.goalSettings).toEqual({ deductionRule: "proportional", deductionGoalId: null, headerBalanceMode: "free_only" });
    });

    it("validates targetMonth when restoring a backup", () => {
        const wish = { id: "w", value: 10, categoryId: "c", description: "D", createdAt: "2026-01-01T00:00:00.000Z" };
        const { snapshot } = normalizeFinanceSnapshot({
            wishItems: [{ ...wish, id: "ok", targetMonth: "2027-03" }, { ...wish, id: "bad", targetMonth: "2027-3" }],
            goalSettings: server,
        });
        const byId = new Map(snapshot.wishItems.map((item) => [item.id, item.targetMonth]));
        expect(byId.get("ok")).toBe("2027-03");
        expect(byId.get("bad")).toBeNull();
        expect(snapshot.goalSettings).toEqual(server);
    });
});
