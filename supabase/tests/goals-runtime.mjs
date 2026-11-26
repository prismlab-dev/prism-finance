import assert from "node:assert/strict";

const userId = "10000000-0000-0000-0000-000000000045";
const cachedRevision = 3;

// Runs right before 045 so the data migration sees legacy planning selections
// and a client cached at revision 3.
export async function seedGoalsLegacy(database) {
    await database.exec(`
        insert into auth.users(id, email) values ('${userId}', 'goals@example.test');
        insert into public.profiles(id, display_name, email) values ('${userId}', 'Goals', 'goals@example.test');
        insert into public.categories(user_id, id, name, type, icon, color, is_active, is_system, sort_order, created_at)
        values ('${userId}', 'goal-cat', 'Objetivos', 'expense', 'star', '#000', true, false, 0, now());
        insert into public.wish_items(user_id, id, value, category_id, priority, description, is_active, created_at)
        values ('${userId}', 'w1', 100, 'goal-cat', '2', 'Legacy', true, now());
        insert into public.finance_preferences(user_id, planning)
        values ('${userId}', '{"wishlistSelections":[{"wishItemId":"w1","monthKey":"2099-05"},{"wishItemId":"w1","monthKey":"2099-03"},{"wishItemId":"w1","monthKey":"2000-01"}],"other":1}');
        insert into public.finance_sync_state(user_id, revision) values ('${userId}', ${cachedRevision})
        on conflict (user_id) do update set revision = excluded.revision;
    `);
}

export async function validateGoalsRuntime(database, expectDatabaseError) {
    await database.exec("reset role");
    for (const fn of ["apply_finance_changes_rowwise(bigint,jsonb,text)", "refresh_goal_balances(uuid,text[])", "apply_goal_changes(jsonb)"]) {
        for (const role of ["anon", "authenticated"]) {
            assert.equal((await database.query(`select has_function_privilege('${role}', 'public.${fn}', 'execute') as ok`)).rows[0].ok, false, `${role} must not execute ${fn}`);
        }
    }
    for (const table of ["goal_balances", "goal_settings"]) {
        const privileges = (await database.query(`select
            has_table_privilege('authenticated','public.${table}','select') as s,
            has_table_privilege('authenticated','public.${table}','insert,update,delete,truncate') as w`)).rows[0];
        assert.deepEqual(privileges, { s: true, w: false }, `${table} must be select-only for clients`);
    }

    await database.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${userId}',false);`);
    const legacy = (await database.query("select target_month::text from public.wish_items where id='w1'")).rows[0];
    assert.equal(legacy.target_month, "2099-03-01");
    const planning = (await database.query("select planning from public.finance_preferences where user_id=auth.uid()")).rows[0].planning;
    assert.deepEqual(planning, { other: 1 }, "wishlistSelections must be removed, other planning keys kept");
    const cachedPage = (await database.query("select public.load_finance_changes($1, 50) as c", [cachedRevision])).rows[0].c;
    assert.equal(Number(cachedPage.current_revision), cachedRevision + 1, "backfill must publish a new revision");
    assert.equal(cachedPage.requires_full_reload, true, "a cached client must reload after the backfill");
    const reloaded = (await database.query("select public.load_finance_snapshot() as s")).rows[0].s;
    assert.ok(reloaded.data.goal_balances.some((row) => row.goal_id === "w1"), "the reload carries the initial projection");

    let revision = cachedRevision + 1;
    const apply = async (upserts, deletes = []) => {
        const result = await database.query("select public.apply_finance_changes($1,$2::jsonb,'goals-test') as result",
            [revision, JSON.stringify({ protocol_version: 2, preferences: { planning: {} }, upserts, deletes })]);
        revision = Number(result.rows[0].result.revision);
        return result.rows[0].result;
    };
    const balances = async () => Object.fromEntries((await database.query("select goal_id, tagged_net, auto_deducted, balance from public.goal_balances")).rows
        .map((row) => [row.goal_id, { tagged: Number(row.tagged_net), deducted: Number(row.auto_deducted), balance: Number(row.balance) }]));
    const goalOf = async (id) => (await database.query("select goal_id from public.transactions where id=$1", [id])).rows[0].goal_id;
    const createdAt = "2026-01-01T12:00:00Z";
    const wallet = (id, initial) => ({ id, name: id, icon: "wallet", type: "checking", initial_balance: initial, balance: initial, currency: "BRL", color: "#000", is_active: true, include_in_main_totals: true, created_at: createdAt });
    const goal = (id, priority, walletId, value) => ({ id, value, category_id: "goal-cat", priority, description: id, link: null, image_url: null, is_active: true, created_at: createdAt, wallet_id: walletId });
    const movement = (id, type, amount, source, destination, goalId = null) => ({
        group: { id: `${id}-g`, beneficiary_name: "Eu", category_name: "Metas", title: id, type, transaction_mode: "single", total_amount: amount,
            source_wallet_id: source, destination_wallet_id: destination, created_at: createdAt },
        tx: { id, group_id: `${id}-g`, amount, scheduled_date: "2026-01-05", status: "paid", paid_at: "2026-01-05T12:00:00Z", created_at: createdAt, goal_id: goalId },
    });
    const applyMovements = (items) => apply({ transaction_groups: items.map((item) => item.group), transactions: items.map((item) => item.tx) });

    // Untagged withdrawal overdraws free: lowest priority first.
    await apply({ wallets: [wallet("conta", 100000), wallet("caixinha", 0)], wish_items: [goal("goal-a", "1", "caixinha", 6000), goal("goal-b", "3", "caixinha", 4000)] });
    const inA = movement("in-a", "transfer", 6000, "conta", "caixinha", "goal-a");
    const inB = movement("in-b", "transfer", 4000, "conta", "caixinha", "goal-b");
    const withdrawal = movement("saque", "expense", 300, "caixinha", null);
    const commit = await applyMovements([inA, inB, withdrawal]);
    let current = await balances();
    assert.deepEqual(current["goal-a"], { tagged: 6000, deducted: 300, balance: 5700 });
    assert.deepEqual(current["goal-b"], { tagged: 4000, deducted: 0, balance: 4000 });
    assert.ok(commit.changes.changes.goal_balances.some((row) => row.goal_id === "goal-a"), "incremental page must publish goal_balances");
    assert.equal((await database.query("select goal_id from public.effective_transactions where id='in-a'")).rows[0].goal_id, "goal-a");

    // Retagging the withdrawal removes the deduction.
    await applyMovements([{ ...withdrawal, tx: { ...withdrawal.tx, goal_id: "goal-a" } }]);
    current = await balances();
    assert.deepEqual(current["goal-a"], { tagged: 5700, deducted: 0, balance: 5700 });

    // Tagged withdrawal from an unfunded goal comes out of free.
    await apply({ wallets: [wallet("signed", 0)], wish_items: [goal("goal-s1", "1", "signed", 100), goal("goal-s2", "2", "signed", 100)] });
    await applyMovements([movement("in-s1", "transfer", 100, "conta", "signed", "goal-s1"), movement("out-s2", "expense", 30, "signed", null, "goal-s2")]);
    current = await balances();
    assert.deepEqual(current["goal-s1"], { tagged: 100, deducted: 30, balance: 70 });
    assert.deepEqual(current["goal-s2"], { tagged: -30, deducted: 0, balance: 0 });

    // Proportional: leftover cents go largest-first, never above a goal's money.
    await apply({ goal_settings: [{ deduction_rule: "proportional" }] });
    const proportionalCase = async (walletId, amounts, deficit) => {
        const ids = amounts.map((_, index) => `${walletId}-${index}`);
        await apply({ wallets: [wallet(walletId, 0)], wish_items: ids.map((id, index) => goal(id, String(index + 1), walletId, amounts[index])) });
        await applyMovements([...ids.map((id, index) => movement(`in-${id}`, "transfer", amounts[index], "conta", walletId, id)),
            movement(`out-${walletId}`, "expense", deficit, walletId, null)]);
        const rows = await balances();
        const deducted = ids.map((id) => rows[id].deducted);
        assert.equal(Math.round(deducted.reduce((sum, value) => sum + value, 0) * 100), Math.round(deficit * 100), `${walletId} total`);
        ids.forEach((id, index) => assert.ok(deducted[index] >= 0 && deducted[index] <= amounts[index], `${id} within its money`));
        return deducted;
    };
    assert.deepEqual(await proportionalCase("prop-a", [100, 200], 100), [33.33, 66.67]);
    assert.deepEqual(await proportionalCase("prop-b", [200, 100], 100), [66.67, 33.33]);
    assert.deepEqual(await proportionalCase("prop-c", [0.01, 0.01, 0.01, 0.01, 0.01], 0.02), [0.01, 0.01, 0, 0, 0]);

    // Fixed goal takes the deficit first, the rest follows priority.
    await apply({ wallets: [wallet("fixed", 0)], wish_items: [goal("goal-f1", "1", "fixed", 50), goal("goal-f2", "2", "fixed", 50)],
        goal_settings: [{ deduction_rule: "fixed_goal", deduction_goal_id: "goal-f2" }] });
    await applyMovements([movement("in-f1", "transfer", 50, "conta", "fixed", "goal-f1"), movement("in-f2", "transfer", 50, "conta", "fixed", "goal-f2"), movement("out-fixed", "expense", 70, "fixed", null)]);
    current = await balances();
    assert.equal(current["goal-f2"].deducted, 50);
    assert.equal(current["goal-f1"].deducted, 20);
    const snapshot = (await database.query("select public.load_finance_snapshot() as s")).rows[0].s;
    assert.equal(snapshot.data.goal_settings.deduction_rule, "fixed_goal");

    // Guards.
    await expectDatabaseError(() => apply({ goal_balances: [{ goal_id: "goal-a", balance: 1 }] }), "GOAL_BALANCES_READ_ONLY");
    await expectDatabaseError(() => apply({}, [{ entity_type: "goal_balance", entity_id: "goal-a" }]), "GOAL_BALANCES_READ_ONLY");
    await expectDatabaseError(() => applyMovements([movement("wrong-wallet", "expense", 10, "conta", null, "goal-a")]), "GOAL_WALLET_MISMATCH");
    const planned = movement("planned-a", "transfer", 10, "conta", "caixinha", "goal-a");
    await applyMovements([{ ...planned, tx: { ...planned.tx, status: "pending", paid_at: null } }]);
    await expectDatabaseError(() => apply({ transaction_groups: [{ ...planned.group, destination_wallet_id: "fixed" }] }), "GOAL_WALLET_MISMATCH");
    assert.equal(await goalOf("planned-a"), "goal-a", "a rejected group edit keeps the tag");
    await expectDatabaseError(() => applyMovements([movement("foreign-goal", "expense", 10, "conta", null, "shared-wish")]), "transactions_goal_fk");

    // Moving a goal to another wallet clears its tags.
    await apply({ wish_items: [goal("goal-b", "3", "conta", 4000)] });
    assert.equal(await goalOf("in-b"), null);
    assert.equal((await balances())["goal-b"].tagged, 0);
    // Deleting a goal's wallet clears its tags too.
    await apply({}, [{ entity_type: "wallet", entity_id: "signed" }]);
    assert.equal((await database.query("select wallet_id from public.wish_items where id='goal-s1'")).rows[0].wallet_id, null);
    assert.equal((await database.query("select count(*)::int as n from public.transactions where goal_id='goal-s1'")).rows[0].n, 0);

    // A completed goal cannot be completed again by another purchase (046).
    const completion = (txId) => ({ ...goal("goal-a", "1", "caixinha", 6000), status: "completed", paid_amount: 10, completed_at: createdAt, completion_transaction_id: txId });
    await apply({ wish_items: [completion("in-a")] });
    await apply({ wish_items: [{ ...completion("in-a"), paid_amount: 12 }] });
    await expectDatabaseError(() => apply({ wish_items: [completion("saque")] }), "GOAL_ALREADY_COMPLETED");
    assert.equal((await database.query("select completion_transaction_id from public.wish_items where id='goal-a'")).rows[0].completion_transaction_id, "in-a");

    // Deleting a goal publishes a goal_balance tombstone to cached clients.
    const beforeDelete = revision;
    await apply({}, [{ entity_type: "wish_item", entity_id: "goal-f1" }]);
    const page = (await database.query("select public.load_finance_changes($1, 50) as c", [beforeDelete])).rows[0].c;
    assert.ok(page.changes.tombstones.some((row) => row.entity_type === "goal_balance" && row.entity_id === "goal-f1"), "goal deletion must tombstone its balance");
    console.log("GOALS OK grants, double completion guard, backfill revision + reload, deductions (priority, fixed, signed nets, proportional cents), retagging, read-only projection, wallet mismatch incl. group edits, tag clearing on goal/wallet change, goal_balance tombstones, effective_transactions.goal_id");
}
