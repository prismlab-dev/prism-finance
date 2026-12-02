import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTransactionAttachmentId } from "./transactionAttachmentIdentity";
import { saveTransactionDetails } from "./transactionDetailsService";

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const upserts: Array<{ table: string; row: Row }> = [];

function query(table: string) {
    const filters: Array<[string, unknown]> = [];
    let mode: "select" | "delete" = "select";
    const matches = () => (tables[table] ?? []).filter((row) => filters.every(([key, value]) => row[key] === value));
    const builder = {
        select: () => builder,
        order: () => builder,
        eq: (key: string, value: unknown) => { filters.push([key, value]); return builder; },
        maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
        delete: () => { mode = "delete"; return builder; },
        upsert: async (row: Row) => {
            upserts.push({ table, row });
            tables[table] = [...(tables[table] ?? []).filter((item) => item.id !== row.id || item.transaction_id !== row.transaction_id), row];
            return { error: null };
        },
        then: (resolve: (value: unknown) => void) => {
            if (mode === "delete") {
                const removed = new Set(matches());
                tables[table] = (tables[table] ?? []).filter((row) => !removed.has(row));
                resolve({ error: null });
            } else resolve({ data: matches(), error: null });
        },
    };
    return builder;
}

vi.mock("../supabaseClient", () => ({
    getSupabaseClient: () => ({ from: query, storage: { from: () => ({ upload: async () => ({ error: null }) }) } }),
}));
vi.mock("./attachmentCleanupService", () => ({ drainAttachmentDeletionQueue: async () => undefined }));
vi.stubGlobal("window", { dispatchEvent: () => true, setTimeout });

describe("saveTransactionDetails", () => {
    beforeEach(() => {
        Object.keys(tables).forEach((key) => delete tables[key]);
        upserts.length = 0;
        tables.transactions = [{ user_id: "u", id: "tx" }];
    });

    it("keeps an attachment removed and re-added with the same file", async () => {
        const file = new File(["recibo"], "recibo.pdf", { type: "application/pdf", lastModified: 1 });
        const id = await createTransactionAttachmentId("tx", file);
        const existing = { id, transactionId: "tx", fileName: file.name, storagePath: `u/tx/${id}-recibo.pdf`, mimeType: file.type, sizeBytes: file.size, createdAt: "2026-01-01" };
        tables.transaction_attachments = [{ user_id: "u", id, transaction_id: "tx", file_name: file.name, storage_path: existing.storagePath, mime_type: file.type, size_bytes: file.size, created_at: existing.createdAt }];

        const details = await saveTransactionDetails({ userId: "u", transactionId: "tx", files: [file], attachmentsToRemove: [existing] });

        expect(details.attachments.map((item) => item.id)).toEqual([id]);
    });

    it("leaves the annotation untouched when it was not edited", async () => {
        tables.transaction_details = [{ user_id: "u", transaction_id: "tx", annotation: "nota" }];
        const details = await saveTransactionDetails({ userId: "u", transactionId: "tx", files: [], attachmentsToRemove: [] });
        expect(upserts.filter((item) => item.table === "transaction_details")).toEqual([]);
        expect(details.annotation).toBe("nota");
    });
});
