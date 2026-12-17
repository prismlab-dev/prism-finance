import assert from "node:assert/strict";
import { createServer } from "vite";

const userId = "10000000-0000-0000-0000-000000000057";
const strangerId = "10000000-0000-0000-0000-000000000058";
const viewerId = "10000000-0000-0000-0000-000000000059";
const createdAt = "2026-01-01T12:00:00Z";
const defaults = { income_category_id: "cat-in", expense_category_id: "cat-out-child", beneficiary_id: "self" };

const wallet = (id, initial = 1000) => ({ id, name: id, icon: "wallet", type: "checking", initial_balance: initial, balance: initial, currency: "BRL", color: "#000000", is_active: true, include_in_main_totals: true, created_at: createdAt });
const category = (id, type, parentId = null) => ({ id, parent_id: parentId, name: id, type, icon: "star", color: null, is_active: true, is_system: false, sort_order: 0, created_at: createdAt });
const registry = {
    wallets: [wallet("main"), wallet("other")],
    categories: [category("cat-in", "income"), category("cat-out", "expense"), category("cat-out-child", "expense", "cat-out")],
    beneficiaries: [{ id: "self", family_id: null, source: "personal", is_self_profile: true, name: "Eu", type: "person", avatar_color: null, avatar_image: null, is_active: true, sort_order: 0, created_at: createdAt }],
};
const row = (date, amount, description, extra = {}) => ({ date, amount, description, ...extra });

export async function validateStatementImportRuntime(database, projectRoot, expectDatabaseError) {
    const actAs = (id) => database.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    const value = async (sql, params = []) => Object.values((await database.query(sql, params)).rows[0] ?? {})[0];
    const revision = () => value("select coalesce(max(revision), 0)::int from public.finance_sync_state where user_id = auth.uid()");
    const apply = async (changes) => value("select public.apply_finance_changes($1, $2::jsonb, 'statement-test')",
        [await revision(), JSON.stringify({ protocol_version: 2, upserts: {}, deletes: [], ...changes })]);
    const preview = async (rows, walletId = "main") => value("select public.preview_statement_import($1, $2::jsonb)", [walletId, JSON.stringify(rows)]);
    const statuses = async (rows, walletId) => (await preview(rows, walletId)).rows.map((item) => item.status);
    const importRows = async (rows, { walletId = "main", base, name = "extrato.csv" } = {}) => value(
        "select public.import_statement($1, $2, $3::jsonb, $4::jsonb, $5, 'statement-test:import')",
        [base ?? await revision(), walletId, JSON.stringify(rows), JSON.stringify(defaults), name]);
    const undo = async (batchId, base) => value("select public.undo_statement_import($1, $2, 'statement-test:import')", [base ?? await revision(), batchId]);
    const counts = () => database.query(`select
        (select count(*)::int from public.transactions) as transactions, (select count(*)::int from public.transaction_groups) as groups,
        (select count(*)::int from public.ledger_entries) as ledger, (select count(*)::int from public.finance_import_rows) as rows,
        (select balance::float from public.wallets where id = 'main') as balance`).then((result) => result.rows[0]);
    const newUser = async (id) => {
        await database.exec(`reset role; insert into auth.users(id, email) values ('${id}', '${id}@example.test');
            insert into public.profiles(id, display_name, email) values ('${id}', 'Teste', '${id}@example.test'); set role authenticated;`);
        await actAs(id);
    };

    await newUser(userId);
    await apply({ upserts: registry });

    // Reimportação e duas compras idênticas no mesmo dia.
    const firstHalf = [row("2026-03-02", 3000, "Salário - Empresa"), row("2026-03-10", -5.5, "Café - Padaria"), row("2026-03-10", -5.5, "CAFE -  padaria"), row("2026-03-12", -80, "Mercado - Centro")];
    assert.deepEqual(await statuses(firstHalf), ["new", "new", "new", "new"]);
    const first = await importRows(firstHalf);
    assert.deepEqual([first.imported, first.already_imported, first.left_out, first.revision], [4, 0, 0, 2]);
    assert.deepEqual(await counts(), { transactions: 4, groups: 4, ledger: 4, rows: 4, balance: 1000 + 3000 - 11 - 80 });
    assert.deepEqual(await statuses(firstHalf), ["imported", "imported", "imported", "imported"]);
    const again = await importRows(firstHalf);
    assert.deepEqual(again, { batch_id: null, revision: 2, imported: 0, already_imported: 4, left_out: 0 }, "reimportar não grava nada");
    assert.equal(await revision(), 2, "importação vazia não publica revisão");

    // Arquivo sobreposto: só o que falta, inclusive a terceira compra idêntica do dia.
    const secondHalf = [row("2026-03-10", -5.5, "Café - Padaria"), row("2026-03-10", -5.5, "Café - Padaria"), row("2026-03-10", -5.5, "Café - Padaria"), row("2026-03-12", -80, "Mercado - Centro"), row("2026-03-20", -42.42, "Farmácia")];
    assert.deepEqual(await statuses(secondHalf), ["imported", "imported", "new", "imported", "new"]);
    const second = await importRows(secondHalf);
    assert.deepEqual([second.imported, second.already_imported], [2, 3]);
    assert.deepEqual(await statuses(firstHalf, "other"), ["new", "new", "new", "new"], "a carteira faz parte da identidade");

    // O cliente recebe a importação pelo mesmo delta incremental das outras gravações.
    const delta = (await value("select public.load_finance_changes(2)")).changes;
    assert.equal(delta.transactions.length, 2);
    assert.equal(delta.ledger_entries.filter((entry) => delta.transactions.some((item) => item.id === entry.transaction_id)).length, 2);
    assert.equal(await value("select updated_by from public.finance_sync_state where user_id = auth.uid()"), "statement-test:import");

    await validateAppParity(projectRoot, await value("select public.load_finance_snapshot()"));

    // Revisão velha, carteira de outra pessoa e escrita direta.
    const beforeFailures = await counts();
    await expectDatabaseError(() => importRows([row("2026-03-25", -1, "Atrasada")], { base: 1 }), "FINANCE_REVISION_CONFLICT:3");
    await expectDatabaseError(() => importRows(firstHalf, { base: 1 }), "FINANCE_REVISION_CONFLICT:3"); // Mesmo sem nada para gravar.
    await expectDatabaseError(() => undo(first.batch_id, 1), "FINANCE_REVISION_CONFLICT:3");
    await expectDatabaseError(() => importRows([row("2026-03-25", -1, "X")], { walletId: "missing" }), "IMPORT_WALLET_NOT_FOUND");
    for (const invalid of [row("25/03/2026", -1, "X"), row("2026-03-25", 0, "X"), row("2026-03-25", -1.001, "X"), row("2026-03-25", "-1", "X"), row("2026-03-25", -1, " ")]) {
        await expectDatabaseError(() => importRows([row("2026-03-25", -9, "Válida"), invalid]), "IMPORT_ROWS_INVALID");
    }
    await expectDatabaseError(() => importRows(Array.from({ length: 2001 }, () => row("2026-03-25", -1, "X"))), "IMPORT_TOO_MANY_ROWS");
    await expectDatabaseError(() => database.query("insert into public.finance_import_rows values (auth.uid(), 'x', 1, 'b', 't', 's')"), "permission denied");
    await expectDatabaseError(() => database.query("delete from public.finance_import_batches"), "permission denied");

    // Falha no meio: o gatilho rejeita a última linha e nada fica, nem o lote.
    await database.exec(`reset role;
        create function public.reject_test_row() returns trigger language plpgsql as $$ begin
            if new.amount = 666 then raise exception 'TEST_ROW_REJECTED'; end if; return new; end; $$;
        create trigger reject_test_row before insert on public.transactions for each row execute function public.reject_test_row();
        set role authenticated;`);
    await expectDatabaseError(() => importRows([row("2026-03-26", -10, "Entra?"), row("2026-03-26", -666, "Falha")]), "TEST_ROW_REJECTED");
    await database.exec("reset role; drop trigger reject_test_row on public.transactions; drop function public.reject_test_row(); set role authenticated;");
    assert.deepEqual(await counts(), beforeFailures, "importação rejeitada não deixa rastro");
    assert.equal(await revision(), 3);

    // A chave única vale mesmo para quem grava por fora da classificação.
    await database.exec("reset role;");
    await expectDatabaseError(() => database.query("insert into public.finance_import_rows select user_id, fingerprint, occurrence, batch_id, transaction_id || 'x', imported_state from public.finance_import_rows limit 1"), "finance_import_rows_pkey");
    await database.exec("set role authenticated;");

    // Desfazer: apaga o que está intacto, mantém o editado e libera o que o usuário apagou.
    const stored = (await database.query(`select t.*, g.title as group_title from public.transactions t join public.transaction_groups g on g.user_id = t.user_id and g.id = t.group_id
        where t.id like 'tx-import-' || $1 || '-%' order by t.id`, [first.batch_id])).rows;
    const asUpsert = ({ group_title: _title, version: _version, user_id: _user, updated_at: _updated, ...item }) => item;
    // Regravar sem mudar nada não é edição; mudar a categoria é.
    await apply({ upserts: { transactions: [asUpsert(stored[1]), { ...asUpsert(stored[3]), category_id: "cat-out" }] } });
    await apply({ deletes: [{ entity_type: "transaction", entity_id: stored[0].id }, { entity_type: "transaction_group", entity_id: stored[0].group_id }] });
    assert.deepEqual(await statuses(firstHalf), ["deleted", "imported", "imported", "imported"], "apagada pelo usuário não volta sozinha; editada continua conhecida");
    assert.deepEqual(await importRows(firstHalf), { batch_id: null, revision: 5, imported: 0, already_imported: 3, left_out: 1 });

    const undone = await undo(first.batch_id);
    assert.deepEqual(undone, { revision: 6, removed: 2, kept: 1 });
    const afterUndo = await counts();
    assert.deepEqual([afterUndo.transactions, afterUndo.groups, afterUndo.ledger, afterUndo.balance], [3, 3, 3, 1000 - 80 - 5.5 - 42.42]);
    assert.equal(await value("select count(*)::int from public.finance_tombstones where entity_type = 'transaction' and version = 6"), 2, "exclusões chegam aos outros dispositivos");
    await expectDatabaseError(() => undo(first.batch_id), "IMPORT_ALREADY_UNDONE");
    await expectDatabaseError(() => undo("missing"), "IMPORT_BATCH_NOT_FOUND");
    assert.deepEqual(await statuses(firstHalf), ["new", "new", "new", "imported"], "desfazer permite importar de novo, sem duplicar a mantida");
    const reimported = await importRows(firstHalf);
    assert.equal(reimported.imported, 3);

    // Apagada pelo usuário só volta se ele pedir.
    const salary = `tx-import-${reimported.batch_id}-0000`;
    await apply({ deletes: [{ entity_type: "transaction", entity_id: salary }, { entity_type: "transaction_group", entity_id: `group-${salary}` }] });
    assert.equal((await importRows([{ ...firstHalf[0], import: true }])).imported, 1);
    assert.deepEqual(await statuses(firstHalf), ["imported", "imported", "imported", "imported"]);
    await validateUndoAfterEveryKindOfEdit({ apply, importRows, undo, value });
    await validatePossibleDuplicate({ apply, preview, statuses, importRows, undo, value });

    // Lista de importações.
    const batches = await value("select public.list_statement_imports()");
    assert.equal(batches.find((batch) => batch.id === first.batch_id).kept_count, 1);
    assert.equal(batches[0].file_name, "extrato.csv");

    // Arquivo grande: importa e desfaz num lote só.
    const large = Array.from({ length: 500 }, (_, index) => row(`2025-${String(1 + (index % 12)).padStart(2, "0")}-${String(1 + (index % 28)).padStart(2, "0")}`, -(1 + (index % 50)), `Compra ${index % 400}`));
    const startedAt = performance.now();
    const bulk = await importRows(large, { walletId: "other" });
    const importMs = performance.now() - startedAt;
    assert.equal(bulk.imported, 500);
    const undoStartedAt = performance.now();
    assert.deepEqual(await undo(bulk.batch_id), { revision: await revision(), removed: 500, kept: 0 });
    const undoMs = performance.now() - undoStartedAt;

    await validateAccess({ database, actAs, value, newUser, preview, importRows, undo, expectDatabaseError, batchId: second.batch_id });
    // Apagar a carteira leva junto o histórico dela.
    await actAs(userId);
    await apply({ deletes: [{ entity_type: "wallet", entity_id: "main" }] });
    assert.equal(await value("select count(*)::int from public.finance_import_rows"), 0);
    console.log(`RUNTIME OK statement import dedup, overlap, atomicity, undo, access and team book (500 rows: import ${importMs.toFixed(0)}ms, undo ${undoMs.toFixed(0)}ms)`);
}

/** Uma importação grava os mesmos campos que o app gravaria criando a transação à mão. */
async function validateAppParity(projectRoot, snapshotResult) {
    const runtime = await createServer({ root: projectRoot, configFile: false, envDir: false,
        optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
    try {
        const mappers = await runtime.ssrLoadModule("/src/supabase/finance/financeRowMappers.ts");
        const { createFinanceSnapshot } = await runtime.ssrLoadModule("/src/context/finance/financeCore.ts");
        const { createTransactionSnapshot } = await runtime.ssrLoadModule("/src/context/finance/transactionCreation/createTransactionSnapshot.ts");
        const data = snapshotResult.data;
        const before = createFinanceSnapshot(data.wallets.map(mappers.fromWalletRow), [], [], null, [], [], [], data.beneficiaries.map(mappers.fromBeneficiaryRow), data.categories.map(mappers.fromCategoryRow), [], [], []);
        for (const imported of data.transactions) {
            const group = mappers.fromTransactionGroupRow(data.transaction_groups.find((item) => item.id === imported.group_id));
            const transaction = mappers.fromTransactionRow(imported);
            const income = group.type === "income";
            const created = createTransactionSnapshot(before, {
                id: transaction.id, type: income ? "income" : "spending", value: income ? transaction.amount : -transaction.amount, date: transaction.scheduledDate,
                inWallet: "main", paymentMethod: "wallet", categoryId: income ? "cat-in" : "cat-out-child", beneficiaryId: "self", description: group.title, notes: group.title,
                status: "paid", transactionMode: "single", tagIds: [],
            }, { userId, now: transaction.createdAt });
            const sameInstant = (item) => ({ ...item, paidAt: item.paidAt && item.paidAt.slice(0, 10), createdAt: null, userId: null });
            assert.deepEqual(sameInstant(transaction), sameInstant(created.transactions[0]));
            assert.deepEqual(sameInstant(group), sameInstant(created.transactionGroups[0]));
        }
    } finally {
        await runtime.close();
    }
}

/** Anotação, tag, pagamento desmarcado e título contam como edição, um de cada vez. */
async function validateUndoAfterEveryKindOfEdit({ apply, importRows, undo, value }) {
    await apply({ upserts: { tags: [{ id: "tag", name: "Tag", color: null, is_active: true, sort_order: 0, created_at: createdAt }] } });
    const batch = await importRows(["anotação", "tag", "pendente", "título", "intacta"].map((name) => row("2026-04-01", -7, name)));
    const id = (index) => `tx-import-${batch.batch_id}-000${index}`;
    const base = (index) => ({ id: id(index), group_id: `group-${id(index)}`, amount: 7, scheduled_date: "2026-04-01", status: "paid", paid_at: "2026-04-01T15:00:00Z", created_at: createdAt });
    await value("insert into public.transaction_details(user_id, transaction_id, annotation) values (auth.uid(), $1, 'nota') returning 1", [id(0)]);
    await apply({ upserts: {
        transaction_tags: [{ transaction_id: id(1), tag_id: "tag" }],
        transactions: [{ ...base(2), notes: "pendente", status: "pending", paid_at: null }, { ...base(3), notes: "título", title: "Outro título" }],
    } });
    const result = await undo(batch.batch_id);
    assert.deepEqual([result.removed, result.kept], [1, 4]);
}

/** Parecida com uma digitada à mão: nunca some nem entra calada, e a digitada não é tocada. */
async function validatePossibleDuplicate({ apply, preview, statuses, importRows, undo, value }) {
    const other = { walletId: "other" };
    const typedRow = () => value("select to_jsonb(t) from public.transactions t where t.id = 'typed'");
    await apply({ upserts: {
        transaction_groups: [{ id: "group-typed", type: "expense", transaction_mode: "single", title: "Aluguel digitado", total_amount: 2100, category_id: "cat-out", category_name: "cat-out", beneficiary_id: "self", beneficiary_name: "Eu", source_wallet_id: "other", created_at: createdAt }],
        transactions: [{ id: "typed", group_id: "group-typed", amount: 2100, scheduled_date: "2026-05-08", status: "pending", created_at: createdAt }],
    } });
    const typed = await typedRow();
    const file = [row("2026-05-09", -2100, "Pix - Aluguel"), row("2026-05-09", -2100, "Pix - Outra pessoa")];

    const review = await preview(file, "other");
    assert.deepEqual(review.rows.map((item) => item.status), ["possible_duplicate", "new"], "uma digitada segura uma linha só");
    assert.deepEqual(review.rows[0].match, { title: "Aluguel digitado", date: "2026-05-08", status: "pending" });
    const byDefault = await importRows(file, other);
    assert.deepEqual([byDefault.imported, byDefault.already_imported, byDefault.left_out], [1, 0, 1], "fica de fora por padrão, e o resultado diz");
    assert.deepEqual(await statuses(file, "other"), ["possible_duplicate", "imported"], "a que ficou de fora continua sendo avisada");

    const chosen = await importRows(file.map((item) => ({ ...item, import: true })), other);
    assert.deepEqual([chosen.imported, chosen.already_imported, chosen.left_out], [1, 1, 0], "entra se o usuário marcar; já importada não entra nem marcada");
    assert.deepEqual(await statuses(file, "other"), ["imported", "imported"]);
    assert.deepEqual([(await undo(chosen.batch_id)).removed, await statuses(file, "other")], [1, ["possible_duplicate", "imported"]]);
    assert.deepEqual([(await undo(byDefault.batch_id)).removed, await statuses(file, "other")], [1, ["possible_duplicate", "new"]]);
    assert.deepEqual(await typedRow(), typed);
}

async function validateAccess({ database, actAs, value, newUser, preview, importRows, undo, expectDatabaseError, batchId }) {
    // Outra pessoa não vê, não importa na carteira alheia nem desfaz.
    await newUser(strangerId);
    assert.equal(await value("select count(*)::int from public.finance_import_batches"), 0);
    assert.equal(await value("select count(*)::int from public.finance_import_rows"), 0);
    assert.deepEqual(await value("select public.list_statement_imports()"), []);
    await expectDatabaseError(() => preview([row("2026-03-10", -5.5, "Café - Padaria")]), "IMPORT_WALLET_NOT_FOUND");
    await expectDatabaseError(() => importRows([row("2026-03-10", -5.5, "Café - Padaria")]), "IMPORT_WALLET_NOT_FOUND");
    await expectDatabaseError(() => undo(batchId), "IMPORT_BATCH_NOT_FOUND");
    await database.exec("set role anon;");
    await expectDatabaseError(() => value("select public.list_statement_imports()"), "permission denied");
    await database.exec("set role authenticated;");

    // Livro da equipe: o dono é a equipe, quem decide é o papel de quem chama.
    await actAs(userId);
    const teamId = await value("select public.create_team('Equipe de importação')");
    const invite = await value("select public.create_team_invite($1::uuid, 'viewer')", [teamId]);
    const teamRows = JSON.stringify([row("2026-03-10", -5.5, "Café - Padaria"), row("2026-03-11", 100, "Aporte")]);
    const teamImport = (base) => value("select public.import_statement($1, 'team-main', $2::jsonb, '{}'::jsonb, null, 'team:import', $3::uuid)", [base, teamRows, teamId]);
    await value("select public.apply_team_finance_changes($1::uuid, 0, $2::jsonb, 'team')", [teamId, JSON.stringify({ protocol_version: 2, upserts: { wallets: [wallet("team-main", 0)] }, deletes: [] })]);
    const ownTransactions = await value("select count(*)::int from public.transactions");
    const teamPreview = await value("select public.preview_statement_import('team-main', $1::jsonb, $2::uuid)", [teamRows, teamId]);
    assert.deepEqual(teamPreview.rows.map((item) => item.status), ["new", "new"], "o livro pessoal não interfere no da equipe");
    const teamBatch = await teamImport(teamPreview.revision);
    assert.equal(teamBatch.imported, 2);
    assert.equal((await teamImport(teamBatch.revision)).already_imported, 2);
    // Na mesma transação: fora dela o set_config local já se desfaz sozinho.
    await database.exec("begin;");
    await value("select public.list_statement_imports($1::uuid)", [teamId]);
    assert.equal(await value("select auth.uid()::text"), userId, "a identidade de quem chamou volta ao normal");
    await database.exec("commit;");
    assert.equal(await value("select count(*)::int from public.transactions"), ownTransactions);
    const teamSnapshot = await value("select public.load_team_finance_snapshot($1::uuid)", [teamId]);
    assert.deepEqual([teamSnapshot.data.transactions.length, Number(teamSnapshot.data.wallets[0].balance)], [2, 94.5]);

    await newUser(viewerId);
    await value("select public.accept_team_invite($1)", [invite.code]);
    assert.equal((await value("select public.list_statement_imports($1::uuid)", [teamId])).length, 1);
    await expectDatabaseError(() => teamImport(teamBatch.revision), "TEAM_FINANCE_FORBIDDEN");
    await expectDatabaseError(() => value("select public.undo_statement_import($1, $2, 'viewer', $3::uuid)", [teamBatch.revision, teamBatch.batch_id, teamId]), "TEAM_FINANCE_FORBIDDEN");
    await actAs(strangerId);
    await expectDatabaseError(() => value("select public.list_statement_imports($1::uuid)", [teamId]), "TEAM_FINANCE_FORBIDDEN");

    await actAs(userId);
    const teamUndo = await value("select public.undo_statement_import($1, $2, 'team:import', $3::uuid)", [teamBatch.revision, teamBatch.batch_id, teamId]);
    assert.deepEqual([teamUndo.removed, teamUndo.kept], [2, 0]);
    await value("select public.delete_team($1::uuid)", [teamId]);
}
