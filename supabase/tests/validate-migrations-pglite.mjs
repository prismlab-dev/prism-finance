import { validateRecurrenceRuntime } from "./recurrence-runtime.mjs";
import { seedGoalMovementsLegacy, seedGoalsLegacy, validateGoalsRuntime } from "./goals-runtime.mjs";
import { validateRecurrenceSyncRuntime } from "./recurrence-sync-runtime.mjs";
import { validatePermanentDeletionRuntime } from "./permanent-deletion-runtime.mjs";
import { validateStatementImportRuntime } from "./statement-import-runtime.mjs";
import { validateOutsideWalletRuntime } from "./outside-wallet-runtime.mjs";
import { validateFinanceSyncPagination } from "./finance-sync-pagination-runtime.mjs";
import { seedLegacyRecurrences, validateLegacyRecurrences } from "./recurrence-legacy.mjs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const database = new PGlite({ extensions: { pgcrypto } });

await database.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create schema extensions;
    create table auth.users (
        id uuid primary key,
        aud text,
        role text,
        email text,
        raw_user_meta_data jsonb,
        encrypted_password text,
        email_confirmed_at timestamptz,
        created_at timestamptz,
        updated_at timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;

    create schema storage;
    create table storage.buckets (
        id text primary key,
        name text not null,
        public boolean not null default false,
        file_size_limit bigint
    );
    create table storage.objects (
        id bigint generated always as identity primary key,
        bucket_id text not null,
        name text not null
    );
    create function storage.foldername(value text) returns text[] language sql immutable as $$
        select string_to_array(value, '/')
    $$;
    grant usage on schema storage to anon, authenticated;
    grant all on storage.objects to anon, authenticated;

    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant usage, select on sequences to anon, authenticated;
    -- Supabase também concede EXECUTE em funções novas a anon/authenticated; "revoke from public" não remove isso.
    alter default privileges in schema public grant execute on functions to anon, authenticated;
`);

const migrationNames = [
    "001_initial_finance_schema.sql",
    "002_transaction_overrides.sql",
    "003_finance_sync_revision.sql",
    "004_transaction_details_and_attachments.sql",
    "005_family_security.sql",
    "006_finance_integrity_and_versions.sql",
    "007_atomic_incremental_finance_rpc.sql",
    "008_attachment_deletion_queue.sql",
    "009_financial_ledger_invariants_and_views.sql",
    "010_invoice_payment_projection.sql",
    "011_correct_composite_foreign_keys.sql",
    "012_cascaded_change_tracking.sql",
    "013_family_shared_wishlists.sql",
    "014_family_share_realtime.sql",
    "015_batched_finance_commits.sql",
    "016_pgcrypto_function_search_path.sql",
    "017_fix_ledger_transaction_delete.sql",
    "018_recurrence_occurrences.sql",
    "019_invoice_history_invariants.sql",
    "020_invoice_assignment.sql",
    "021_recurrence_projection.sql",
    "022_recurrence_integrity_and_sync.sql",
    "023_recurrence_deletion_exclusions.sql",
    "024_recurrence_registry_references.sql",
    "025_explicit_transaction_routing.sql",
    "026_paid_card_routing_guard.sql",
    "027_attachment_retry_upsert.sql",
    "028_explicit_invoice_precedence.sql",
    "029_delete_own_account.sql",
    "030_clear_occurrence_on_series_exit.sql",
    "031_card_group_wallet_detach.sql",
    "032_removed_installments.sql",
    "033_teams.sql",
    "034_team_finance_owner.sql",
    "035_team_expenses.sql",
    "036_team_expense_category.sql",
    "039_team_expense_share_paid.sql",
    "040_team_expense_projection_payload.sql",
    "041_team_income.sql",
    "043_team_expense_rows_index.sql",
    "045_goals.sql",
    "046_goal_completion_guard.sql",
    "048_finance_changes_single_page.sql",
    "049_team_expense_fixes.sql",
    "050_revoke_helper_function_grants.sql",
    "052_family_shared_goal_status.sql",
    "053_goal_reserved_amount.sql",
    "054_goal_movements.sql",
    "055_goal_start_month.sql",
    "056_keep_preferences_when_absent.sql",
    "057_statement_import.sql",
    "058_pluggy_connections.sql",
    "061_statement_import_category.sql",
    "059_sync_error_reports.sql",
    "060_team_repayment.sql",
    "062_restore_commitment_defaults.sql",
    "063_transfer_outside_wallet.sql",
    "064_production_catch_up.sql",
];

let legacyRecurrences;
for (const migrationName of migrationNames) {
    if (migrationName === "018_recurrence_occurrences.sql") legacyRecurrences = await seedLegacyRecurrences(database);
    if (migrationName === "045_goals.sql") await seedGoalsLegacy(database);
    if (migrationName === "054_goal_movements.sql") await seedGoalMovementsLegacy(database);
    if (migrationName === "006_finance_integrity_and_versions.sql") {
        await database.exec(`
            insert into auth.users(id, email, created_at, updated_at)
            values ('10000000-0000-0000-0000-000000000099', 'legacy@example.test', now(), now());
            insert into public.profiles(id, display_name, email)
            values ('10000000-0000-0000-0000-000000000099', 'Legacy', 'legacy@example.test');
            insert into public.transaction_groups(
                user_id, id, beneficiary_name, category_name, title, type,
                transaction_mode, total_amount, installment_count, created_at
            ) values (
                '10000000-0000-0000-0000-000000000099', 'legacy-zero-installment-group',
                'Legacy', 'Legacy', 'Legacy installment', 'expense',
                'installment', 10, 0, now()
            );
            insert into public.transactions(
                user_id, id, group_id, installment_number, amount,
                scheduled_date, status, created_at
            ) values (
                '10000000-0000-0000-0000-000000000099', 'legacy-zero-installment-transaction',
                'legacy-zero-installment-group', 0, 10, current_date, 'pending', now()
            );
        `);
    }
    if (migrationName === "016_pgcrypto_function_search_path.sql") {
        // Reproduce an existing deployment created by the original 005/007:
        // pgcrypto is in Supabase's extensions schema, while the functions can
        // only resolve public and pg_temp. Migration 016 must repair both.
        await database.exec(`
            alter function public.create_family_invite(uuid, integer)
                set search_path = public, pg_temp;
            alter function public.apply_finance_changes_rowwise(bigint, jsonb, text)
                set search_path = public, pg_temp;
        `);
    }
    // Git on Windows checks migrations out with CRLF; normalize so the replay is identical everywhere.
    const sql = (await readFile(join(projectRoot, "supabase", "migrations", migrationName), "utf8")).replace(/\r\n/g, "\n");
    await database.exec(sql);
    if (migrationName === "001_initial_finance_schema.sql") {
        // Match Supabase, which keeps pgcrypto outside the public schema.
        await database.exec("alter extension pgcrypto set schema extensions");
    }
    console.log(`MIGRATION OK ${migrationName}`);
}
await validateLegacyRecurrences(database, legacyRecurrences);

const normalizedLegacyInstallments = await database.query(`
    select g.installment_count, t.installment_number
      from public.transaction_groups g
      join public.transactions t on t.user_id = g.user_id and t.group_id = g.id
     where g.id = 'legacy-zero-installment-group'
`);
if (
    normalizedLegacyInstallments.rows[0]?.installment_count !== null ||
    normalizedLegacyInstallments.rows[0]?.installment_number !== null
) {
    throw new Error("legacy non-positive installment values were not normalized");
}

await database.exec(`
    insert into auth.users(id, email, created_at, updated_at)
    values
        ('10000000-0000-0000-0000-000000000001', 'owner@example.test', now(), now()),
        ('10000000-0000-0000-0000-000000000002', 'member@example.test', now(), now());
    insert into public.profiles(id, display_name, email)
    values
        ('10000000-0000-0000-0000-000000000001', 'Owner', 'owner@example.test'),
        ('10000000-0000-0000-0000-000000000002', 'Member', 'member@example.test');
    set role authenticated;
    select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
`);

async function expectDatabaseError(action, expectedFragment) {
    try {
        await action();
    } catch (error) {
        if (String(error.message).includes(expectedFragment)) {
            return;
        }
        throw error;
    }
    throw new Error(`expected database error containing ${expectedFragment}`);
}

async function applyChanges(expectedRevision, changes, clientId) {
    const result = await database.query(
        "select public.apply_finance_changes($1, $2::jsonb, $3) as commit",
        [expectedRevision, JSON.stringify({ protocol_version: 2, ...changes }), clientId],
    );
    return result.rows[0]?.commit;
}

const familyResult = await database.query("select public.create_family('Runtime validation') as family_id");
if (!familyResult.rows[0]?.family_id) {
    throw new Error("create_family did not return a family id");
}
const familyId = familyResult.rows[0].family_id;
const inviteResult = await database.query("select public.create_family_invite($1::uuid, 24) as invite", [familyId]);
const inviteCode = inviteResult.rows[0]?.invite?.code;
await database.query("select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', false)");
await database.query("select public.accept_family_invite($1)", [inviteCode]);
const memberRole = await database.query("select role from public.family_members where user_id = auth.uid()");
if (memberRole.rows[0]?.role !== "member") {
    throw new Error("accepted invitation did not create a regular member");
}
await expectDatabaseError(
    () => database.query("update public.family_members set role = 'admin' where user_id = auth.uid()"),
    "permission denied",
);
await database.query("select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false)");

const commit = await applyChanges(0, {
    preferences: { planning: {} },
    upserts: {
        wallets: [{
            id: "wallet-runtime", name: "Wallet", icon: "wallet", type: "checking",
            balance: 999, initial_balance: 100, currency: "BRL", color: "#000000",
            is_active: true, include_in_main_totals: true, created_at: "2026-01-01T00:00:00Z",
        }],
        categories: [{
            id: "wishlist-category", parent_id: null, name: "Objetivos", type: "expense", icon: "star",
            color: "#123456", is_active: true, is_system: false, sort_order: 0, created_at: "2026-01-01T00:00:00Z",
        }],
        wish_items: [{
            id: "shared-wish", value: 250, category_id: "wishlist-category", priority: "2",
            description: "Shared goal", link: null, image_url: null, is_active: true, created_at: "2026-01-01T00:00:00Z",
        }, {
            id: "done-wish", value: 900, category_id: "wishlist-category", priority: "2",
            description: "Done goal", link: null, image_url: null, is_active: true, created_at: "2026-01-02T00:00:00Z",
            status: "completed", completed_at: "2026-02-01T00:00:00Z", paid_amount: 777,
        }],
    },
    deletes: [],
}, "pglite-runtime");
if (Number(commit?.revision) !== 1 || Number(commit?.changes?.changes?.wallets?.[0]?.balance) !== 100 || commit?.snapshot) {
    throw new Error(`unexpected canonical commit: ${JSON.stringify(commit)}`);
}
await database.query("select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', false)");
const familyContextResult = await database.query("select public.get_current_family_context() as context");
const ownerWishlist = familyContextResult.rows[0]?.context?.shared_wishlists?.find(
    (wishlist) => wishlist.owner.uid === "10000000-0000-0000-0000-000000000001",
);
const directWishlistResult = await database.query("select count(*)::integer as count from public.wish_items");
const shareRevisionResult = await database.query("select revision from public.family_share_sync_state where family_id = $1", [familyId]);
const sharedGoalKeys = Object.keys(ownerWishlist?.items?.[0] ?? {});
const sharedByStatus = Object.fromEntries((ownerWishlist?.items ?? []).map((item) => [item.id, item.status]));
if (sharedByStatus["shared-wish"] !== "active" || sharedByStatus["done-wish"] !== "completed") {
    throw new Error(`family goals projection must expose the goal status: ${JSON.stringify(sharedByStatus)}`);
}
if (["wallet_id", "paid_amount", "balance", "counts_in_header"].some((key) => sharedGoalKeys.includes(key))) {
    throw new Error(`family goals projection leaked private goal fields: ${sharedGoalKeys.join(",")}`);
}
if (ownerWishlist?.items?.length !== 2 || directWishlistResult.rows[0]?.count !== 0 || Number(shareRevisionResult.rows[0]?.revision) < 1) {
    throw new Error("family sharing either bypassed RLS or omitted its scoped wishlist/revision projection");
}
await database.query("select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false)");
await expectDatabaseError(
    () => applyChanges(0, { preferences: { planning: {} }, upserts: {}, deletes: [] }, "stale-runtime"),
    "FINANCE_REVISION_CONFLICT:1",
);

const invoiceCommit = await applyChanges(1, {
    preferences: { planning: {} },
    upserts: {
        credit_cards: [{
            id: "card-runtime", name: "Card", icon: "card", color: "#111111", credit_limit: 1000,
            closing_day: 10, due_day: 17, bank_wallet_id: null, is_active: true, created_at: "2026-01-01T00:00:00Z",
        }],
        transaction_groups: [{
            id: "purchase-group", beneficiary_name: "Owner", category_name: "Compras", title: "Compra",
            type: "expense", transaction_mode: "single", total_amount: 50,
            credit_card_id: "card-runtime", created_at: "2026-01-01T00:00:00Z",
        }],
        credit_card_invoices: [{
            id: "invoice-runtime", credit_card_id: "card-runtime", cycle_key: "2026-01",
            closing_date: "2026-01-10", due_date: "2026-01-17", total_amount: 0,
            paid_amount: 0, status: "open", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
        }],
        transactions: [{
            id: "purchase-runtime", group_id: "purchase-group", amount: 50, scheduled_date: "2026-01-05",
            status: "pending", invoice_id: "invoice-runtime", credit_card_id: "card-runtime", created_at: "2026-01-01T00:00:00Z",
        }],
    },
    deletes: [],
}, "invoice-runtime");
const legacyPurchase = invoiceCommit?.changes?.changes?.transactions?.find((row) => row.id === "purchase-runtime");
if (legacyPurchase?.commitment !== "posted" || legacyPurchase?.routing_override !== false) {
    throw new Error("legacy transaction upsert did not default commitment and routing_override");
}
if (Number(invoiceCommit?.changes?.changes?.credit_card_invoices?.[0]?.total_amount) !== 50) {
    throw new Error("invoice total was not derived from purchase transactions");
}

const paymentNote = "[prism-invoice-payment]|invoice-runtime|card-runtime";
const paymentCommit = await applyChanges(2, {
    preferences: { planning: {}, favorite_wallet_id: "wallet-runtime" },
    upserts: {
        transaction_groups: [{
            id: "payment-group", beneficiary_name: "Owner", category_name: "Fatura", title: "Pagamento",
            notes: paymentNote, type: "expense", transaction_mode: "single", total_amount: 50,
            source_wallet_id: "wallet-runtime", created_at: "2026-01-17T00:00:00Z",
        }],
        transactions: [{
            id: "payment-runtime", group_id: "payment-group", amount: 50, scheduled_date: "2026-01-17",
            status: "paid", paid_at: "2026-01-17T12:00:00Z", payment_for_invoice_id: "invoice-runtime",
            created_at: "2026-01-17T00:00:00Z",
        }],
    },
    deletes: [],
}, "payment-runtime");
const paidInvoice = paymentCommit?.changes?.changes?.credit_card_invoices?.find((invoice) => invoice.id === "invoice-runtime");
const paidWallet = paymentCommit?.changes?.changes?.wallets?.find((wallet) => wallet.id === "wallet-runtime");
const paidTransaction = paymentCommit?.changes?.changes?.transactions?.find((transaction) => transaction.id === "payment-runtime");
if (
    paidInvoice?.status !== "paid" ||
    Number(paidInvoice?.paid_amount) !== 50 ||
    Number(paidWallet?.balance) !== 50 ||
    paidTransaction?.payment_for_invoice_id !== "invoice-runtime"
) {
    throw new Error("invoice payment did not derive invoice and wallet projections");
}
await expectDatabaseError(
    () => applyChanges(3, {
        preferences: { planning: {} },
        upserts: {
            transaction_groups: [{
                id: "overpay-group", beneficiary_name: "Owner", category_name: "Fatura", title: "Overpay",
                notes: paymentNote, type: "expense", transaction_mode: "single", total_amount: 1,
                created_at: "2026-01-18T00:00:00Z",
            }],
            transactions: [{
                id: "overpay-runtime", group_id: "overpay-group", amount: 1, scheduled_date: "2026-01-18",
                status: "paid", paid_at: "2026-01-18T12:00:00Z", payment_for_invoice_id: "invoice-runtime",
                created_at: "2026-01-18T00:00:00Z",
            }],
        },
        deletes: [],
    }, "overpay-runtime"),
    "INVOICE_OVERPAYMENT",
);
await expectDatabaseError(
    () => applyChanges(3, {
        preferences: { planning: {} },
        upserts: {
            transaction_groups: [{
                id: "forged-total-group", beneficiary_name: "Owner", category_name: "Teste", title: "Forged total",
                type: "expense", transaction_mode: "single", total_amount: 999, created_at: "2026-01-18T00:00:00Z",
            }],
        },
        deletes: [],
    }, "forged-total-runtime"),
    "TRANSACTION_GROUP_TOTAL_MISMATCH",
);
await expectDatabaseError(
    () => applyChanges(3, {
        preferences: { planning: {} },
        upserts: { ledger_entries: [{ id: "forged-ledger" }] },
        deletes: [],
    }, "forged-ledger-runtime"),
    "FINANCE_LEDGER_IS_SERVER_MANAGED",
);
await database.query(`
    insert into public.transaction_attachments(
        user_id, id, transaction_id, file_name, storage_path, mime_type, size_bytes
    ) values (
        auth.uid(), 'attachment-runtime', 'payment-runtime', 'receipt.pdf',
        auth.uid()::text || '/payment-runtime/receipt.pdf', 'application/pdf', 100
    )
`);

const deleteCommit = await applyChanges(3, {
    preferences: { planning: {}, favorite_wallet_id: "wallet-runtime" },
    upserts: {},
    deletes: [{ entity_type: "wallet", entity_id: "wallet-runtime" }],
}, "delete-runtime");
const reopenedInvoice = deleteCommit?.changes?.changes?.credit_card_invoices?.find((invoice) => invoice.id === "invoice-runtime");
const cascadedTombstone = deleteCommit?.changes?.changes?.tombstones?.find(
    (item) => item.entity_type === "transaction" && item.entity_id === "payment-runtime",
);
const attachmentQueueResult = await database.query(
    "select count(*)::integer as count from public.attachment_deletion_queue where storage_path like '%receipt.pdf'",
);
if (
    reopenedInvoice?.status !== "open" ||
    !cascadedTombstone ||
    Number(cascadedTombstone.version) !== 4 ||
    attachmentQueueResult.rows[0]?.count !== 1
) {
    throw new Error("wallet cascade did not reopen the invoice, publish tombstones, and queue attachment cleanup");
}
const cascadePageResult = await database.query("select public.load_finance_changes(3, 1) as changes");
const cascadePage = cascadePageResult.rows[0]?.changes;
const pageInvoice = cascadePage?.changes?.credit_card_invoices?.find((invoice) => invoice.id === "invoice-runtime");
const pageTombstone = cascadePage?.changes?.tombstones?.find(
    (item) => item.entity_type === "transaction" && item.entity_id === "payment-runtime",
);
if (
    Number(cascadePage?.until_revision) !== 4 ||
    pageInvoice?.status !== "open" ||
    cascadePage?.changes?.preferences?.favorite_wallet_id !== null ||
    !pageTombstone
) {
    throw new Error("incremental page omitted a cascade projection or dependent tombstone");
}

await applyChanges(4, {
    preferences: { planning: {} },
    upserts: {
        wallets: [{
            id: "protected-wallet", name: "Protected", icon: "wallet", type: "checking",
            balance: 10, initial_balance: 10, currency: "BRL", color: "#222222",
            is_active: true, include_in_main_totals: true, created_at: "2026-01-20T00:00:00Z",
        }],
    },
    deletes: [],
}, "legacy-protection-setup");
await database.query(
    "select public.save_finance_snapshot(5, $1::jsonb, 'legacy-runtime')",
    [JSON.stringify({ preferences: { planning: {} }, wallets: [] })],
);
const protectedWallet = await database.query("select count(*)::integer as count from public.wallets where id = 'protected-wallet'");
if (protectedWallet.rows[0]?.count !== 1) {
    throw new Error("legacy empty snapshot deleted a canonical wallet");
}
await applyChanges(6, {
    preferences: { planning: {} },
    upserts: {},
    deletes: [{ entity_type: "wallet", entity_id: "protected-wallet" }],
}, "legacy-resurrection-setup");
await database.query(
    "select public.save_finance_snapshot(7, $1::jsonb, 'legacy-runtime')",
    [JSON.stringify({
        preferences: { planning: {} },
        wallets: [{
            id: "protected-wallet", name: "Stale", icon: "wallet", type: "checking",
            balance: 10, initial_balance: 10, currency: "BRL", color: "#222222",
            is_active: true, include_in_main_totals: true, created_at: "2026-01-20T00:00:00Z",
        }],
    })],
);
const resurrectedWallet = await database.query("select count(*)::integer as count from public.wallets where id = 'protected-wallet'");
if (resurrectedWallet.rows[0]?.count !== 0) {
    throw new Error("legacy stale snapshot resurrected a tombstoned wallet");
}
await database.exec(`
    reset role;
    update public.finance_sync_state
       set revision = 9, updated_at = now(), updated_by = 'unlogged-runtime-gap'
     where user_id = '10000000-0000-0000-0000-000000000001';
    set role authenticated;
    select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
`);
const gapResult = await database.query("select public.load_finance_changes(8, 50) as changes");
if (gapResult.rows[0]?.changes?.requires_full_reload !== true) {
    throw new Error("unlogged revision gap did not require a full reload");
}

const snapshotResult = await database.query("select public.load_finance_snapshot() as snapshot");
if (Number(snapshotResult.rows[0]?.snapshot?.revision) !== 9) {
    throw new Error("atomic snapshot did not expose revision 9");
}

await database.exec(`
    reset role;
    insert into auth.users(id, email, created_at, updated_at)
    values ('10000000-0000-0000-0000-000000000003', 'volume@example.test', now(), now());
    insert into public.profiles(id, display_name, email)
    values ('10000000-0000-0000-0000-000000000003', 'Volume', 'volume@example.test');
    set role authenticated;
    select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', false);
`);

const bulkSize = 500;
const bulkGroups = Array.from({ length: bulkSize }, (_, index) => ({
    id: `bulk-group-${String(index).padStart(4, "0")}`,
    beneficiary_name: "Volume",
    category_name: "Income",
    title: `Income ${index}`,
    type: "income",
    transaction_mode: "single",
    total_amount: 1,
    source_wallet_id: "bulk-wallet",
    created_at: "2026-01-01T00:00:00Z",
}));
const bulkTransactions = Array.from({ length: bulkSize }, (_, index) => ({
    id: `bulk-tx-${String(index).padStart(4, "0")}`,
    group_id: `bulk-group-${String(index).padStart(4, "0")}`,
    amount: 1,
    scheduled_date: "2026-01-01",
    status: "paid",
    paid_at: "2026-01-01T12:00:00Z",
    created_at: "2026-01-01T12:00:00Z",
}));
const bulkStartedAt = performance.now();
const bulkCommit = await applyChanges(0, {
    preferences: { planning: {}, favorite_wallet_id: "bulk-wallet" },
    upserts: {
        wallets: [{
            id: "bulk-wallet", name: "Bulk", icon: "wallet", type: "checking", balance: 0,
            initial_balance: 0, currency: "BRL", color: "#000000", is_active: true,
            include_in_main_totals: true, created_at: "2026-01-01T00:00:00Z",
        }],
        transaction_groups: bulkGroups,
        transactions: bulkTransactions,
    },
    deletes: [],
}, "bulk-runtime");
const bulkElapsedMs = performance.now() - bulkStartedAt;
const bulkLedgerCount = await database.query(`
    select count(*)::integer as count, max(balance_after)::numeric as final_balance
      from public.ledger_entries
     where user_id = auth.uid() and wallet_id = 'bulk-wallet'
`);
if (
    Number(bulkCommit?.revision) !== 1 ||
    bulkCommit?.snapshot ||
    bulkLedgerCount.rows[0]?.count !== bulkSize ||
    Number(bulkLedgerCount.rows[0]?.final_balance) !== bulkSize
) {
    throw new Error("batched high-volume commit produced an invalid projection");
}

const compactCommit = await applyChanges(1, {
    preferences: { planning: {}, favorite_wallet_id: "bulk-wallet" },
    upserts: {
        transactions: [{
            ...bulkTransactions[bulkSize - 1],
            amount: 2,
        }],
    },
    deletes: [],
}, "compact-runtime");
if (
    compactCommit?.snapshot ||
    compactCommit?.changes?.changes?.transactions?.length !== 1 ||
    Number(compactCommit?.changes?.changes?.wallets?.[0]?.balance) !== bulkSize + 1
) {
    throw new Error("an incremental commit returned more than its canonical changed rows");
}

const legacyShapeResult = await database.query(
    "select public.apply_finance_changes(2, $1::jsonb, 'old-browser-runtime') as commit",
    [JSON.stringify({ preferences: { planning: {}, favorite_wallet_id: "bulk-wallet" }, upserts: {}, deletes: [] })],
);
if (Number(legacyShapeResult.rows[0]?.commit?.snapshot?.revision) !== 3) {
    throw new Error("a pre-015 browser did not receive its compatible snapshot response");
}

const directTransactionDeleteCommit = await applyChanges(3, {
    preferences: { planning: {}, favorite_wallet_id: "bulk-wallet" },
    upserts: {},
    deletes: [
        { entity_type: "transaction", entity_id: "bulk-tx-0000" },
        { entity_type: "transaction_group", entity_id: "bulk-group-0000" },
    ],
}, "direct-transaction-delete-runtime");
const directlyDeletedRows = await database.query(`
    select
        (select count(*)::integer from public.transactions where id = 'bulk-tx-0000') as transaction_count,
        (select count(*)::integer from public.ledger_entries where transaction_id = 'bulk-tx-0000') as ledger_count
`);
if (
    Number(directTransactionDeleteCommit?.revision) !== 4 ||
    directlyDeletedRows.rows[0]?.transaction_count !== 0 ||
    directlyDeletedRows.rows[0]?.ledger_count !== 0
) {
    throw new Error("direct paid transaction deletion did not cascade its server-managed ledger projection");
}

console.log(`RUNTIME OK family RLS/share, CAS, batched ${bulkSize}-row projection (${bulkElapsedMs.toFixed(0)}ms), compact commits, cascades, direct transaction deletion, tombstones, safe legacy adapter, gap fallback and atomic load`);
await validateRecurrenceRuntime(database, expectDatabaseError);
await validateGoalsRuntime(database, expectDatabaseError);
await validateRecurrenceSyncRuntime(database, projectRoot, expectDatabaseError);
await validatePermanentDeletionRuntime(database, projectRoot);
await validateTeams();
await validatePreferencesKeptWhenAbsent();
await validateStatementImportRuntime(database, projectRoot, expectDatabaseError);
await validateOutsideWalletRuntime(database, expectDatabaseError);
await validateHelperFunctionGrants();
await validateDeleteOwnAccount();
try {
    await validateFinanceSyncPagination(database, expectDatabaseError);
} finally {
    await database.close();
}

async function validateTeams() {
    const ownerId = "10000000-0000-0000-0000-000000000001";
    const memberId = "10000000-0000-0000-0000-000000000002";
    const actAs = (userId) => database.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    await database.exec("set role authenticated;");
    await actAs(ownerId);
    const teamId = (await database.query("select public.create_team('Runtime team') as id")).rows[0].id;
    const invite = (await database.query("select public.create_team_invite($1::uuid, 'viewer') as invite", [teamId])).rows[0].invite;
    await actAs(memberId);
    await database.query("select public.accept_team_invite($1)", [invite.code]);
    await expectDatabaseError(() => database.query("select public.create_team_invite($1::uuid, 'member')", [teamId]), "TEAM_ADMIN_REQUIRED");
    await expectDatabaseError(() => database.query("update public.team_members set role = 'admin' where user_id = auth.uid()"), "permission denied");
    await actAs(ownerId);
    await database.query("select public.update_team_member_role($1::uuid, $2::uuid, 'admin')", [teamId, memberId]);
    await actAs(memberId);
    await expectDatabaseError(() => database.query("select public.remove_team_member($1::uuid, $2::uuid)", [teamId, ownerId]), "TEAM_OWNER_IS_PROTECTED");
    const team = (await database.query("select public.get_current_team() as team")).rows[0].team;
    if (team.current_user_role !== "admin" || team.members.length !== 2) {
        throw new Error(`get_current_team returned unexpected data: ${JSON.stringify(team)}`);
    }
    console.log("RUNTIME OK teams invites, roles and owner protection");

    const teamWallet = {
        id: "team-wallet", name: "Caixa", icon: "wallet", type: "checking", balance: 0,
        initial_balance: 0, currency: "BRL", color: "#000000", is_active: true,
        include_in_main_totals: true, created_at: "2026-01-01T00:00:00Z",
    };
    const teamChanges = JSON.stringify({ protocol_version: 2, upserts: { wallets: [teamWallet] }, deletes: [] });
    const teamCommit = (await database.query(
        "select public.apply_team_finance_changes($1::uuid, 0, $2::jsonb, 'team-runtime') as commit", [teamId, teamChanges],
    )).rows[0].commit;
    const identity = (await database.query("select auth.uid()::text as uid")).rows[0].uid;
    const teamSnapshot = (await database.query("select public.load_team_finance_snapshot($1::uuid) as snap", [teamId])).rows[0].snap;
    const ownWallets = (await database.query("select public.load_finance_snapshot() as snap")).rows[0].snap.data?.wallets ?? [];
    if (
        Number(teamCommit?.revision) !== 1 || identity !== memberId ||
        teamSnapshot.data?.wallets?.[0]?.id !== "team-wallet" || ownWallets.some((w) => w.id === "team-wallet")
    ) {
        throw new Error(`team finance scope leaked or failed: ${JSON.stringify({ teamCommit, identity })}`);
    }
    await actAs(ownerId);
    await database.query("select public.update_team_member_role($1::uuid, $2::uuid, 'viewer')", [teamId, memberId]);
    await actAs(memberId);
    await database.query("select public.load_team_finance_changes($1::uuid, 0, 50)", [teamId]);
    await expectDatabaseError(() => database.query(
        "select public.apply_team_finance_changes($1::uuid, 1, $2::jsonb, 'viewer')", [teamId, teamChanges],
    ), "TEAM_FINANCE_FORBIDDEN");
    await actAs("10000000-0000-0000-0000-000000000003");
    await expectDatabaseError(() => database.query("select public.load_team_finance_snapshot($1::uuid)", [teamId]), "TEAM_FINANCE_FORBIDDEN");
    await expectDatabaseError(() => database.query("select * from public.wallets where user_id = $1::uuid", [teamId]).then((r) => {
        if (r.rows.length) throw new Error("outsider read team wallets");
        throw new Error("rls-ok");
    }), "rls-ok");
    await actAs(memberId);
    console.log("RUNTIME OK team finance scope, role gating and identity restore");

    await actAs(ownerId);
    await database.query("select public.update_team_member_role($1::uuid, $2::uuid, 'member')", [teamId, memberId]);
    const personalRevision = async () => Number((await database.query("select public.load_finance_snapshot() as snap")).rows[0].snap.revision);
    const group = (id, type, amount, teamExpense) => ({
        id, beneficiary_name: "Eu", category_name: "Equipe", title: id, type, transaction_mode: "single",
        total_amount: amount, source_wallet_id: "team-pay-wallet", created_at: "2026-02-01T00:00:00Z", team_expense: teamExpense,
    });
    const tx = (id, amount) => ({ id, group_id: id, amount, scheduled_date: "2026-02-01", status: "paid", paid_at: "2026-02-01T12:00:00Z", created_at: "2026-02-01T12:00:00Z" });
    const payWallet = { ...teamWallet, id: "team-pay-wallet", name: "Pessoal" };
    const commitPersonal = async (groups, transactions) => database.query(
        "select public.apply_finance_changes($1, $2::jsonb, 'team-expense-runtime') as commit",
        [await personalRevision(), JSON.stringify({ protocol_version: 2, upserts: { wallets: [payWallet], transaction_groups: groups, transactions }, deletes: [] })],
    );
    // Dono paga 90 dividido igualmente entre os dois: o membro deve 45.
    await commitPersonal([group("team-lunch", "expense", 90, { kind: "expense", teamId, mode: "equal", shares: [{ memberId: ownerId, value: 0 }, { memberId: memberId, value: 0 }] })], [tx("team-lunch", 90)]);
    await expectDatabaseError(() => commitPersonal(
        [group("team-bad", "expense", 50, { kind: "expense", teamId, mode: "fixed", shares: [{ memberId, value: 10 }] })], [tx("team-bad", 50)],
    ), "TEAM_EXPENSE_SPLIT_MISMATCH");
    await actAs(memberId);
    // Membro paga 30 de software, custo 100% da equipe: não gera dívida.
    await commitPersonal([group("team-saas", "expense", 30, { kind: "expense", teamId, mode: "team", shares: [] })], [tx("team-saas", 30)]);
    let view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    const net = (id) => Number(view.balances.find((b) => b.member_id === id)?.net ?? 0);
    if (!view.expenses.every((e) => "category_name" in e) || view.expenses.length !== 2 || net(ownerId) !== 45 || net(memberId) !== -45 || JSON.stringify(view).includes("team-pay-wallet")) {
        throw new Error(`team expense projection invalid: ${JSON.stringify(view)}`);
    }
    await actAs(ownerId);
    // Dono recebe o pix de 45 do membro: acerto zera os saldos.
    await commitPersonal([group("team-settle", "income", 45, { kind: "settlement", teamId, fromMemberId: memberId })], [tx("team-settle", 45)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    if (net(ownerId) !== 0 || net(memberId) !== 0) throw new Error(`settlement did not zero balances: ${JSON.stringify(view.balances)}`);
    // Acerto pendente não moveu dinheiro: não abate a dívida.
    await commitPersonal([group("team-settle-pending", "income", 10, { kind: "settlement", teamId, fromMemberId: memberId })], [{ ...tx("team-settle-pending", 10), status: "pending", paid_at: null }]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    if (net(ownerId) !== 0 || net(memberId) !== 0) throw new Error(`pending settlement changed balances: ${JSON.stringify(view.balances)}`);
    // Parte confirmada dentro da despesa (paidAt) não gera dívida nem transação nova.
    await commitPersonal([group("team-paid-share", "expense", 20, { kind: "expense", teamId, mode: "equal", shares: [{ memberId: ownerId, value: 0 }, { memberId, value: 0, paidAt: "2026-02-02T00:00:00Z" }] })], [tx("team-paid-share", 20)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    const paidRow = view.expenses.find((e) => e.group_id === "team-paid-share");
    if (net(ownerId) !== 0 || net(memberId) !== 0 || !paidRow?.shares.find((share) => share.memberId === memberId)?.paid || paidRow?.team_expense?.kind !== "expense") {
        throw new Error(`paid share should not create debt: ${JSON.stringify({ balances: view.balances, paidRow })}`);
    }
    // Receita: o dono recebe 60 dividido igualmente e passa a dever 30 ao membro.
    await commitPersonal([group("team-income", "income", 60, { kind: "income", teamId, mode: "equal", shares: [{ memberId: ownerId, value: 0 }, { memberId, value: 0 }] })], [tx("team-income", 60)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    if (net(ownerId) !== -30 || net(memberId) !== 30) throw new Error(`team income balances invalid: ${JSON.stringify(view.balances)}`);
    await expectDatabaseError(() => commitPersonal(
        [group("team-income-bad", "expense", 10, { kind: "income", teamId, mode: "team", shares: [] })], [tx("team-income-bad", 10)],
    ), "TEAM_EXPENSE_INVALID");
    // Acerto parcial de 20 numa parte de 50: confirmar a parte com settledAmount 20 zera, sem contar o acerto duas vezes.
    await commitPersonal([group("team-partial", "expense", 100, { kind: "expense", teamId, mode: "equal", shares: [{ memberId: ownerId, value: 0 }, { memberId, value: 0 }] })], [tx("team-partial", 100)]);
    await commitPersonal([group("team-partial-settle", "income", 20, { kind: "settlement", teamId, fromMemberId: memberId })], [tx("team-partial-settle", 20)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    // A receita de 60 já deixava o dono devendo 30: os 30 em aberto da parte compensam.
    if (net(ownerId) !== 0) throw new Error(`partial settlement must leave 30 open: ${JSON.stringify(view.balances)}`);
    await commitPersonal([group("team-partial", "expense", 100, { kind: "expense", teamId, mode: "equal", shares: [{ memberId: ownerId, value: 0 }, { memberId, value: 0, paidAt: "2026-02-04T00:00:00Z", settledAmount: 20 }] })], [tx("team-partial", 100)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    const partialShare = view.expenses.find((e) => e.group_id === "team-partial")?.shares.find((share) => share.memberId === memberId);
    if (net(ownerId) !== -30 || Number(partialShare?.settled) !== 20) throw new Error(`confirmed partial share double counted: ${JSON.stringify({ balances: view.balances, partialShare })}`);
    // Centavos: 0,03 entre 2 soma o total (0,02 + 0,01), em vez de 2 x 0,02; o saldo não muda após a limpeza.
    await commitPersonal([group("team-cents", "expense", 0.03, { kind: "expense", teamId, mode: "equal", shares: [{ memberId: ownerId, value: 0 }, { memberId, value: 0 }] })], [tx("team-cents", 0.03)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    const centShares = view.expenses.find((e) => e.group_id === "team-cents")?.shares.map((share) => Number(share.amount));
    if (JSON.stringify(centShares) !== JSON.stringify([0.02, 0.01])) throw new Error(`cent split must sum the total: ${JSON.stringify(centShares)}`);
    await actAs(memberId);
    await database.query("select public.remove_team_expense($1::uuid, $2::uuid, 'team-cents')", [teamId, ownerId]);
    await database.query("select public.remove_team_expense($1::uuid, $2::uuid, 'team-lunch')", [teamId, ownerId]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    await actAs(ownerId);
    const ownerStillHas = (await database.query("select count(*)::integer as c from public.transactions where user_id = auth.uid() and id = 'team-lunch'")).rows[0].c;
    if (view.expenses.some((e) => e.group_id === "team-lunch") || ownerStillHas !== 1) {
        throw new Error("removing from team must hide it for the team and keep it in the payer ledger");
    }
    await actAs(memberId);
    // Ex-membro: a parte histórica continua e pode ser quitada; parte nova exige membro atual.
    await actAs(ownerId);
    const formerShares = [{ memberId: ownerId, value: 0 }, { memberId, value: 0 }];
    await commitPersonal([group("team-former", "expense", 40, { kind: "expense", teamId, mode: "equal", shares: formerShares })], [tx("team-former", 40)]);
    await database.query("select public.remove_team_member($1::uuid, $2::uuid)", [teamId, memberId]);
    await commitPersonal([{ ...group("team-former", "expense", 40, { kind: "expense", teamId, mode: "equal", shares: [formerShares[0], { memberId, value: 0, paidAt: "2026-02-03T00:00:00Z" }] }), title: "renomeada" }], [tx("team-former", 40)]);
    view = (await database.query("select public.get_team_expenses($1::uuid) as v", [teamId])).rows[0].v;
    if (!view.expenses.find((e) => e.group_id === "team-former")?.shares.find((share) => share.memberId === memberId)?.paid) {
        throw new Error(`former member share must stay and be settleable: ${JSON.stringify(view.expenses)}`);
    }
    await expectDatabaseError(() => commitPersonal(
        [group("team-former-new", "expense", 40, { kind: "expense", teamId, mode: "equal", shares: formerShares })], [tx("team-former-new", 40)],
    ), "TEAM_EXPENSE_SHARES_INVALID");
    console.log("RUNTIME OK team expenses: split validation, balances, settlement, removal and narrow projection");
}

async function validateDeleteOwnAccount() {
    const ownerId = "10000000-0000-0000-0000-000000000001";
    await database.exec(`select set_config('request.jwt.claim.sub', '${ownerId}', false);`);
    await database.query("select public.delete_own_account()");
    await database.exec("reset role;");
    const leftovers = await database.query(`
        select
            (select count(*)::integer from auth.users where id = $1) as users,
            (select count(*)::integer from public.profiles where id = $1) as profiles,
            (select count(*)::integer from public.wallets where user_id = $1) as wallets,
            (select count(*)::integer from public.transactions where user_id = $1) as transactions,
            (select count(*)::integer from public.ledger_entries where user_id = $1) as ledger,
            (select count(*)::integer from public.families where owner_user_id = $1) as families,
            (select count(*)::integer from public.teams) as teams,
            (select count(*)::integer from auth.users where id = '10000000-0000-0000-0000-000000000002') as other_users
    `, [ownerId]);
    const row = leftovers.rows[0];
    if (row.users || row.profiles || row.wallets || row.transactions || row.ledger || row.families || row.teams || row.other_users !== 1) {
        throw new Error(`delete_own_account left data behind: ${JSON.stringify(row)}`);
    }
    await database.exec("set role anon;");
    await expectDatabaseError(() => database.query("select public.delete_own_account()"), "permission denied");
    console.log("RUNTIME OK delete_own_account cascades user data and is denied to anon");
}

async function validatePreferencesKeptWhenAbsent() {
    await database.exec("reset role;");
    await database.query("select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false)");
    const revisionOf = async () => Number((await database.query("select revision from public.finance_sync_state where user_id = auth.uid()")).rows[0].revision);
    const budgets = [{ id: "budget-runtime", amount: 400 }];
    await applyChanges(await revisionOf(), { preferences: { planning: { budgets } }, upserts: {}, deletes: [] }, "prefs-runtime");
    await applyChanges(await revisionOf(), { upserts: {}, deletes: [] }, "prefs-absent-runtime");
    const saved = (await database.query("select planning from public.finance_preferences where user_id = auth.uid()")).rows[0];
    if (JSON.stringify(saved?.planning?.budgets) !== JSON.stringify(budgets)) {
        throw new Error(`delta sem preferences apagou o planejamento: ${JSON.stringify(saved)}`);
    }
    console.log("RUNTIME OK delta without preferences keeps planning");
}

async function validateHelperFunctionGrants() {
    await database.exec("reset role;");
    // Mantém em sincronia com a lista de 050_revoke_helper_function_grants.sql, mais as RPCs públicas criadas depois dela.
    const publicFunctions = [
        "accept_family_invite", "accept_team_invite", "apply_finance_changes", "apply_team_finance_changes",
        "cancel_family_invite", "cancel_team_invite", "create_family", "create_family_invite", "create_team",
        "create_team_invite", "current_team_role", "delete_own_account", "delete_team", "get_current_family",
        "get_current_family_context", "get_current_team", "get_team_expenses", "is_family_admin", "is_family_member",
        "is_team_manager", "load_finance_changes", "load_finance_snapshot", "load_team_finance_changes",
        "load_team_finance_snapshot", "remove_family_member", "remove_team_expense", "remove_team_member",
        "save_finance_snapshot", "update_team", "update_team_member_role",
        "preview_statement_import", "import_statement", "undo_statement_import", "list_statement_imports",
    ];
    const exposed = await database.query(`
        select p.oid::regprocedure::text as signature
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prosecdef and p.proname <> all($1::text[])
           and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
         order by 1
    `, [publicFunctions]);
    if (exposed.rows.length) {
        throw new Error(`helpers SECURITY DEFINER com EXECUTE para anon/authenticated: ${exposed.rows.map((r) => r.signature).join(", ")}`);
    }
    console.log("RUNTIME OK helper SECURITY DEFINER functions are not executable by anon/authenticated");
}
