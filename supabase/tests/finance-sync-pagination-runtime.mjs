import assert from "node:assert/strict";

const userId = "10000000-0000-0000-0000-000000000067";
const walletId = "pagination-wallet";
const wallet = {
    id: walletId, name: "Carteira", icon: "wallet", type: "checking",
    initial_balance: 100, currency: "BRL", color: "#000000",
    is_active: true, include_in_main_totals: true, created_at: "2026-01-01T00:00:00Z",
};
const paidExpense = {
    transaction_groups: [{
        id: "pagination-group", beneficiary_name: "Teste", category_name: "Teste", title: "Despesa",
        type: "expense", transaction_mode: "single", total_amount: 30, source_wallet_id: walletId,
        created_at: "2026-01-01T00:00:00Z",
    }],
    transactions: [{
        id: "pagination-expense", group_id: "pagination-group", amount: 30,
        scheduled_date: "2026-01-01", status: "paid", paid_at: "2026-01-01T12:00:00Z",
        created_at: "2026-01-01T12:00:00Z",
    }],
};

export async function validateFinanceSyncPagination(database, expectDatabaseError) {
    await database.exec("reset role");
    await database.query("insert into auth.users (id, email) values ($1, 'sync-pagination@example.test')", [userId]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);

    const rpc = async (sql, params) => (await database.query(sql, params)).rows[0].result;
    const commit = (revision, upserts, deletes = []) => rpc(
        "select public.apply_finance_changes($1, $2::jsonb, 'sync-pagination') as result",
        [revision, JSON.stringify({ protocol_version: 2, upserts, deletes })],
    );
    const snapshot = async () => {
        const { revision, data, tombstones } = await rpc("select public.load_finance_snapshot() as result");
        return { revision, data, tombstones };
    };
    const page = (revision) => rpc("select public.load_finance_changes($1, 1) as result", [revision]);

    // The wallet is created at revision 1. The paid expense changes its projected balance at revision 2.
    await commit(0, { wallets: [wallet] });
    const afterCreation = await snapshot();
    await commit(1, paidExpense);
    const afterPayment = await snapshot();
    assert.equal(Number(afterPayment.data.wallets[0].balance), 70);
    assert.equal(Number(afterPayment.data.ledger_entries[0].balance_after), 70);
    const overwrittenUpsert = await page(0);

    await commit(2, {}, [{ entity_type: "wallet", entity_id: walletId }]);
    const afterDeletion = await snapshot();
    assert.equal(Number(afterDeletion.revision), 3);
    assert.ok(afterDeletion.tombstones.some((row) => row.entity_type === "wallet" && row.entity_id === walletId));
    assert.ok(afterDeletion.tombstones.some((row) => row.entity_type === "ledger_entry"));
    assert.ok((await page(2)).changes.tombstones.some((row) => row.entity_type === "wallet" && row.entity_id === walletId));

    // A stale create is rejected by CAS. With the current revision, a dangling wallet reference
    // still fails atomically, whereas a deliberate upsert of the wallet can supersede its tombstone.
    await expectDatabaseError(() => commit(0, { wallets: [wallet] }), "FINANCE_REVISION_CONFLICT:3");
    await assert.rejects(() => commit(3, paidExpense), { code: "23503" });
    assert.deepEqual(await snapshot(), afterDeletion, "the rejected reference must leave the canonical snapshot intact");
    await commit(3, { wallets: [wallet] });
    const afterRecreation = await snapshot();
    assert.equal(Number(afterRecreation.revision), 4);
    assert.equal(afterRecreation.data.wallets[0].id, walletId);
    assert.ok(!afterRecreation.tombstones.some((row) => row.entity_type === "wallet" && row.entity_id === walletId));
    const overwrittenDelete = await page(2);

    // A page may request a full reload when a complete historical revision is unavailable.
    // A page ending at the requested revision must reproduce its rows and deletions.
    const expectedWallet = Number(overwrittenUpsert.until_revision) === 1
        ? afterCreation.data.wallets[0]
        : afterPayment.data.wallets[0];
    const containsWalletUpsert = overwrittenUpsert.changes.wallets.some((row) =>
        row.id === walletId && Number(row.balance) === Number(expectedWallet.balance),
    );
    const containsDeletionOrRecreation = Number(overwrittenDelete.until_revision) === 3
        ? overwrittenDelete.changes.tombstones.some((row) => row.entity_type === "wallet" && row.entity_id === walletId)
        : overwrittenDelete.changes.wallets.some((row) => row.id === walletId);
    assert.deepEqual({
        creationAvailable: overwrittenUpsert.requires_full_reload || containsWalletUpsert,
        deletionAvailable: overwrittenDelete.requires_full_reload || containsDeletionOrRecreation,
    }, { creationAvailable: true, deletionAvailable: true }, "incremental pages must not omit changes from the revision they claim to serve");
}
