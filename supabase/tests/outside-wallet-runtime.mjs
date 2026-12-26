import assert from "node:assert/strict";

const userId = "10000000-0000-0000-0000-000000000063";
const createdAt = "2026-01-01T12:00:00Z";
const wallet = (id) => ({ id, name: id, icon: "wallet", type: "checking", initial_balance: 1000, balance: 1000, currency: "BRL", color: "#000000", is_active: true, include_in_main_totals: true, created_at: createdAt });

export async function validateOutsideWalletRuntime(database, expectDatabaseError) {
    await database.exec(`reset role; insert into auth.users(id, email) values ('${userId}', 'fora@example.test');
        insert into public.profiles(id, display_name, email) values ('${userId}', 'Teste', 'fora@example.test'); set role authenticated;`);
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    const apply = async (upserts) => {
        const { rows } = await database.query("select coalesce(max(revision), 0)::int as revision from public.finance_sync_state where user_id = auth.uid()");
        return database.query("select public.apply_finance_changes($1, $2::jsonb, 'outside-test')", [rows[0].revision, JSON.stringify({ protocol_version: 2, deletes: [], upserts })]);
    };
    const transfer = (id, source, destination, status = "paid") => ({
        transaction_groups: [{ id: `group-${id}`, beneficiary_name: "Eu", category_name: "Transferência", title: id, type: "transfer", transaction_mode: "single", total_amount: 100, source_wallet_id: source, destination_wallet_id: destination, created_at: createdAt }],
        transactions: [{ id, group_id: `group-${id}`, amount: 100, scheduled_date: "2026-01-10", status, paid_at: status === "paid" ? "2026-01-10T12:00:00Z" : null, created_at: createdAt }],
    });
    const balances = async () => Object.fromEntries((await database.query("select id, balance::float from public.wallets order by id")).rows.map((item) => [item.id, item.balance]));

    await apply({ wallets: [wallet("a"), wallet("b")] });
    await apply(transfer("sai", "a", null));
    assert.deepEqual(await balances(), { a: 900, b: 1000 }, "para fora só debita a origem");
    await apply(transfer("entra", null, "b"));
    assert.deepEqual(await balances(), { a: 900, b: 1100 }, "de fora só credita o destino");
    await apply(transfer("normal", "a", "b"));
    assert.deepEqual(await balances(), { a: 800, b: 1200 }, "entre carteiras movimenta as duas");

    const pending = transfer("depois", null, "a", "pending");
    await apply(pending);
    assert.deepEqual(await balances(), { a: 800, b: 1200 });
    await apply({ transactions: [{ ...pending.transactions[0], status: "paid", paid_at: "2026-01-12T12:00:00Z" }] });
    assert.deepEqual(await balances(), { a: 900, b: 1200 });

    await expectDatabaseError(() => apply(transfer("nada", null, null)), "transaction_groups_transfer_wallets_check");
    await expectDatabaseError(() => apply(transfer("mesma", "a", "a")), "transaction_groups_transfer_wallets_check");

    // O reparo linha a linha precisa chegar ao mesmo livro que o lote.
    await database.exec("reset role");
    const ledger = () => database.query("select id, wallet_id, amount::float from public.ledger_entries where user_id = $1 order by id", [userId]).then((result) => result.rows);
    const before = await ledger();
    for (const id of ["sai", "entra", "normal", "depois"]) await database.query("select public.rebuild_transaction_ledger($1, $2)", [userId, id]);
    assert.deepEqual(await ledger(), before);
    await database.exec("set role authenticated");
    console.log("RUNTIME OK transfers with one side outside the app move only the existing wallet");
}
