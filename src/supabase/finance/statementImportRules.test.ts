// @vitest-environment node
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { StatementImportRow } from "../../context/finance/statementImport/types";

// A regra de duplicidade vive só na migration 057; aqui ela roda de verdade, sobre tabelas mínimas.
// Gravação, desfazer, RLS e equipe estão em supabase/tests/statement-import-runtime.mjs, com o esquema completo.
const OWNER = "10000000-0000-0000-0000-000000000001";
const database = new PGlite();

const cafe = (date = "2026-03-10"): StatementImportRow => ({ date, amount: -5.5, description: "Café - Padaria" });

async function classify(rows: StatementImportRow[], walletId = "main") {
    const result = await database.query<{ status: string; occurrence: number; match: string | null; fingerprint: string }>(
        "select status, occurrence, match_transaction_id as match, fingerprint from public.classify_statement_rows($1, $2, $3::jsonb) order by row_index",
        [OWNER, walletId, JSON.stringify(rows)],
    );
    return result.rows;
}

async function statusesOf(rows: StatementImportRow[], walletId?: string) {
    return (await classify(rows, walletId)).map((row) => row.status);
}

/** Registra as linhas como importadas, com uma transação para cada. */
async function remember(rows: StatementImportRow[], prefix: string) {
    const classified = await classify(rows);
    for (const [index, row] of classified.entries()) {
        if (row.status === "imported") continue;
        await addTransaction(`${prefix}-${index}`, rows[index]);
        await database.query("insert into public.finance_import_rows values ($1, $2, $3, 'batch', $4, 'state')", [OWNER, row.fingerprint, row.occurrence, `${prefix}-${index}`]);
    }
}

async function addTransaction(id: string, row: Pick<StatementImportRow, "date" | "amount">, options: { status?: string; type?: string; from?: string | null; to?: string | null; cardId?: string | null } = {}) {
    const { status = "paid", type = row.amount > 0 ? "income" : "expense", from = "main", to = null, cardId = null } = options;
    await database.query("insert into public.transaction_groups(user_id, id, type, title, source_wallet_id, destination_wallet_id, credit_card_id) values ($1, $2, $3, $2, $4, $5, $6)", [OWNER, id, type, from, to, cardId]);
    await database.query("insert into public.transactions(user_id, id, group_id, amount, scheduled_date, status, paid_at) values ($1, $2, $2, $3, $4, $5, case when $5 = 'paid' then $4::date + time '12:00' end)", [OWNER, id, Math.abs(row.amount), row.date, status]);
}

beforeAll(async () => {
    await database.exec(`
        create role anon nologin; create role authenticated nologin;
        create schema auth; create function auth.uid() returns uuid language sql stable as 'select null::uuid';
        create table public.finance_owners(id uuid primary key);
        create table public.wallets(user_id uuid, id text, primary key (user_id, id));
        create table public.credit_cards(user_id uuid, id text, primary key (user_id, id));
        create table public.transaction_groups(user_id uuid, id text, type text, transaction_mode text, title text, category_id text, beneficiary_id text,
            source_wallet_id text, destination_wallet_id text, credit_card_id text, team_expense jsonb);
        create table public.transactions(user_id uuid, id text, group_id text, amount numeric(14, 2), scheduled_date date, status text, paid_at timestamptz, title text, notes text,
            category_id text, beneficiary_id text, source_wallet_id text, destination_wallet_id text, credit_card_id text, routing_override boolean not null default false, payment_for_invoice_id text, goal_id text);
        create table public.transaction_details(user_id uuid, transaction_id text, annotation text);
        create table public.transaction_attachments(user_id uuid, id text, transaction_id text);
        create table public.transaction_tags(user_id uuid, transaction_id text, tag_id text);
        create function public.resolve_transaction_routing(text, text, boolean) returns text language sql immutable as 'select case when $3 then $1 else coalesce($1, $2) end';
    `);
    await database.exec(await readFile(new URL("../../../supabase/migrations/057_statement_import.sql", import.meta.url), "utf8"));
    await database.exec(`insert into public.finance_owners values ('${OWNER}'); insert into public.wallets values ('${OWNER}', 'main'), ('${OWNER}', 'other');`);
}, 30_000);

beforeEach(async () => {
    await database.exec(`
        delete from public.finance_import_batches; delete from public.transactions; delete from public.transaction_groups;
        insert into public.finance_import_batches(user_id, id, source, wallet_id, revision, imported_count) values ('${OWNER}', 'batch', 'bank_statement', 'main', 1, 1);
    `);
});

afterAll(() => database.close());

describe("impressão digital", () => {
    const fingerprint = async (row: StatementImportRow, walletId?: string) => (await classify([row], walletId))[0].fingerprint;

    it("ignora acento, maiúsculas e espaços da descrição", async () => {
        expect(await fingerprint({ ...cafe(), description: "  CAFE  -\tpadaria " })).toBe(await fingerprint(cafe()));
    });

    it.each([
        ["data", { ...cafe(), date: "2026-03-11" }],
        ["valor", { ...cafe(), amount: -5.51 }],
        ["sinal", { ...cafe(), amount: 5.5 }],
        ["descrição", { ...cafe(), description: "Café - Padaria 2" }],
    ])("muda com %s", async (_field, row) => {
        expect(await fingerprint(row)).not.toBe(await fingerprint(cafe()));
    });

    it("muda com a carteira", async () => {
        expect(await fingerprint(cafe(), "other")).not.toBe(await fingerprint(cafe()));
    });
});

describe("ocorrência e sobreposição", () => {
    it("numera compras idênticas do mesmo dia e mantém as duas", async () => {
        const rows = await classify([cafe(), { ...cafe(), amount: -80 }, cafe()]);
        expect(rows.map((row) => [row.status, row.occurrence])).toEqual([["new", 1], ["new", 1], ["new", 2]]);
    });

    it("reconhece o mesmo arquivo inteiro na segunda vez", async () => {
        const file = [cafe(), cafe(), cafe("2026-03-12")];
        await remember(file, "a");
        expect(await statusesOf(file)).toEqual(["imported", "imported", "imported"]);
    });

    it("traz de um arquivo sobreposto só o que falta, em qualquer ordem", async () => {
        await remember([cafe("2026-03-09"), cafe("2026-03-10")], "a");
        // O primeiro arquivo foi baixado no meio do dia 10; o segundo já tem a segunda compra.
        expect(await statusesOf([cafe("2026-03-20"), cafe("2026-03-10"), cafe("2026-03-10")])).toEqual(["new", "imported", "new"]);
    });

    it("distingue a que o usuário apagou", async () => {
        await remember([cafe(), cafe()], "a");
        await database.query("delete from public.transactions where id = 'a-0'");
        expect(await statusesOf([cafe(), cafe()])).toEqual(["deleted", "imported"]);
    });
});

describe("possível duplicada", () => {
    it.each([
        ["até 3 dias depois", "2026-03-13", "possible_duplicate"],
        ["até 3 dias antes", "2026-03-07", "possible_duplicate"],
        ["a 4 dias", "2026-03-14", "new"],
    ])("olha a data próxima: %s", async (_label, date, expected) => {
        await addTransaction("typed", cafe(date));
        expect(await statusesOf([cafe()])).toEqual([expected]);
    });

    it("aceita uma conta ainda pendente, mas não uma cancelada", async () => {
        await addTransaction("cancelled", cafe(), { status: "cancelled" });
        expect(await statusesOf([cafe()])).toEqual(["new"]);
        await addTransaction("pending", cafe(), { status: "pending" });
        expect(await statusesOf([cafe()])).toEqual(["possible_duplicate"]);
    });

    it("segura uma linha por transação digitada, a mais próxima", async () => {
        await addTransaction("typed", cafe("2026-03-11"));
        const rows = await classify([cafe("2026-03-10"), cafe("2026-03-11"), cafe("2026-03-11")]);
        expect(rows.map((row) => [row.status, row.match])).toEqual([["new", null], ["possible_duplicate", "typed"], ["new", null]]);
    });

    it("vê os dois lados de uma transferência", async () => {
        await addTransaction("transfer", cafe(), { type: "transfer", from: "other", to: "main" });
        expect(await statusesOf([cafe(), { ...cafe(), amount: 5.5 }])).toEqual(["new", "possible_duplicate"]);
        expect(await statusesOf([cafe(), { ...cafe(), amount: 5.5 }], "other")).toEqual(["possible_duplicate", "new"]);
    });

    it("ignora outra carteira, compra no cartão e o que já veio de um extrato", async () => {
        await addTransaction("other-wallet", cafe(), { from: "other" });
        await addTransaction("card", cafe(), { cardId: "card" });
        await remember([{ ...cafe(), description: "Outra loja" }], "a");
        expect(await statusesOf([cafe()])).toEqual(["new"]);
    });
});
