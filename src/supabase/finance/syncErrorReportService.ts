import { getSupabaseClient } from "../supabaseClient";

export async function sendSyncErrorReport(report: unknown): Promise<void> {
    const { error } = await getSupabaseClient().from("sync_error_reports").insert({ report });
    if (error) throw error;
}
