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

// Runs right before 054: a goal funded the legacy way (tagged transfer + reservation).
export async function seedGoalMovementsLegacy(database) {
    await database.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${userId}',false);`);
    const createdAt = "2026-01-01T12:00:00Z";
    const wallet = (id, initial) => ({ id, name: id, icon: "wallet", type: "checking", initial_balance: initial, balance: initial, currency: "BRL", color: "#000", is_active: true, include_in_main_totals: true, created_at: createdAt });
    const legacyGoal = { id: "legacy-goal", value: 2000, category_id: "goal-cat", priority: "2", description: "Legacy goal", link: null, image_url: null, is_active: true, created_at: createdAt, wallet_id: "legacy-box" };
    const apply = async (upserts) => {
        const revision = Number((await database.query("select revision from public.finance_sync_state where user_id=auth.uid()")).rows[0].revision);
        const planning = (await database.query("select planning from public.finance_preferences where user_id=auth.uid()")).rows[0].planning;
        await database.query("select public.apply_finance_changes($1,$2::jsonb,'seed')", [revision, JSON.stringify({ protocol_version: 2, preferences: { planning }, upserts, deletes: [] })]);
    };
    await apply({ wallets: [wallet("legacy-main", 1000), wallet("legacy-box", 0)], wish_items: [legacyGoal] });
    await apply({
        transaction_groups: [{ id: "legacy-in-g", beneficiary_name: "Eu", category_name: "Metas", title: "Guardar", type: "transfer", transaction_mode: "single", total_amount: 700,
            source_wallet_id: "legacy-main", destination_wallet_id: "legacy-box", created_at: createdAt }],
        transactions: [{ id: "legacy-in", group_id: "legacy-in-g", amount: 700, scheduled_date: "2026-01-05", status: "paid", paid_at: "2026-01-05T12:00:00Z", created_at: createdAt, goal_id: "legacy-goal" }],
    });
    await apply({ wish_items: [{ ...legacyGoal, reserved_amount: 150 }] });
    await database.exec("reset role");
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
    assert.ok(Number(cachedPage.current_revision) > cachedRevision, "backfill must publish a new revision");
    assert.equal(cachedPage.requires_full_reload, true, "a cached client must reload after the backfill");
    const reloaded = (await database.query("select public.load_finance_snapshot() as s")).rows[0].s;
    assert.ok(reloaded.data.goal_balances.some((row) => row.goal_id === "w1"), "the reload carries the initial projection");

    let revision = Number(cachedPage.current_revision);
    const apply = async (upserts, deletes = []) => {
        const result = await database.query("select public.apply_finance_changes($1,$2::jsonb,'goals-test') as result",
            [revision, JSON.stringify({ protocol_version: 2, preferences: { planning: {} }, upserts, deletes })]);
        revision = Number(result.rows[0].result.revision);
        return result.rows[0].result;
    };
    const balances = async () => Object.fromEntries((await database.query("select goal_id, tagged_net, auto_deducted, balance from public.goal_balances")).rows
        .map((row) => [row.goal_id, { tagged: Number(row.tagged_net), deducted: Number(row.auto_deducted), balance: Number(row.balance) }]));
    const createdAt = "2026-01-01T12:00:00Z";
    const wallet = (id, initial) => ({ id, name: id, icon: "wallet", type: "checking", initial_balance: initial, balance: initial, currency: "BRL", color: "#000", is_active: true, include_in_main_totals: true, created_at: createdAt });
    const goal = (id, priority, value, movements) => ({ id, value, category_id: "goal-cat", priority, description: id, link: null, image_url: null, is_active: true, created_at: createdAt, ...(movements ? { movements } : {}) });
    const add = (id, walletId, amount) => ({ id, wallet_id: walletId, amount, date: "2026-01-05", note: null });
    const expense = (id, amount, source) => ({
        transaction_groups: [{ id: `${id}-g`, beneficiary_name: "Eu", category_name: "Metas", title: id, type: "expense", transaction_mode: "single", total_amount: amount,
            source_wallet_id: source, destination_wallet_id: null, created_at: createdAt }],
        transactions: [{ id, group_id: `${id}-g`, amount, scheduled_date: "2026-01-05", status: "paid", paid_at: "2026-01-05T12:00:00Z", created_at: createdAt }],
    });
    const walletsOf = async (id) => (await database.query("select wallets from public.goal_balances where goal_id=$1", [id])).rows[0].wallets
        .map((row) => [row.wallet_id, Number(row.balance)]);

    // A goal reserves money in several wallets; an outflow beyond free deducts lowest priority first.
    await apply({ wallets: [wallet("conta", 10000), wallet("caixinha", 10000)] });
    const commit = await apply({ wish_items: [goal("goal-a", "1", 6000, [add("a1", "caixinha", 6000), add("a2", "conta", 500)]), goal("goal-b", "3", 4000, [add("b1", "caixinha", 4000)])] });
    assert.ok(commit.changes.changes.goal_balances.some((row) => row.goal_id === "goal-a"), "incremental page must publish goal_balances");
    assert.deepEqual(await walletsOf("goal-a"), [["caixinha", 6000], ["conta", 500]]);
    await apply(expense("saque", 300, "caixinha"));
    let current = await balances();
    assert.deepEqual(current["goal-a"], { tagged: 6500, deducted: 300, balance: 6200 });
    assert.deepEqual(current["goal-b"], { tagged: 4000, deducted: 0, balance: 4000 });

    // Giving money back releases it in that wallet only.
    await apply({ wish_items: [goal("goal-a", "1", 6000, [add("a1", "caixinha", 6000), add("a2", "conta", 500), add("a3", "conta", -500)])] });
    assert.deepEqual(await walletsOf("goal-a"), [["caixinha", 5700], ["conta", 0]]);

    // Guards: no overdrawn wallet share, no reservation beyond free, valid movements only.
    await expectDatabaseError(() => apply({ wish_items: [goal("goal-b", "3", 4000, [add("b1", "caixinha", 4000), add("b2", "caixinha", -4001)])] }), "GOAL_MOVEMENT_OVERDRAWN");
    await expectDatabaseError(() => apply({ wish_items: [goal("goal-b", "3", 4000, [add("b1", "caixinha", 4000), add("b3", "conta", 10001)])] }), "GOAL_WALLET_INSUFFICIENT");
    await expectDatabaseError(() => apply({ wish_items: [goal("goal-b", "3", 4000, [add("b1", "caixinha", 4000), add("b4", "nowhere", 1)])] }), "GOAL_MOVEMENT_INVALID");
    await expectDatabaseError(() => apply({ wish_items: [goal("goal-b", "3", 4000, [{ id: "b5", wallet_id: "conta", amount: "1", date: "2026-01-05" }])] }), "GOAL_MOVEMENT_INVALID");
    await expectDatabaseError(() => apply({ goal_balances: [{ goal_id: "goal-a", balance: 1 }] }), "GOAL_BALANCES_READ_ONLY");
    await expectDatabaseError(() => apply({}, [{ entity_type: "goal_balance", entity_id: "goal-a" }]), "GOAL_BALANCES_READ_ONLY");
    // A payload without movements keeps the stored ones.
    await apply({ wish_items: [goal("goal-b", "3", 4500)] });
    assert.equal((await balances())["goal-b"].tagged, 4000);

    // 055: start_month is written only when present in the payload.
    await apply({ wish_items: [{ ...goal("goal-b", "3", 4500), start_month: "2027-02-01" }] });
    await apply({ wish_items: [goal("goal-b", "3", 4500)] });
    assert.equal((await database.query("select start_month::text from public.wish_items where id='goal-b'")).rows[0].start_month, "2027-02-01");

    // Proportional: leftover cents go largest-first, never above a goal's money.
    await apply({ goal_settings: [{ deduction_rule: "proportional" }] });
    const proportionalCase = async (walletId, amounts, deficit) => {
        const ids = amounts.map((_, index) => `${walletId}-${index}`);
        const total = amounts.reduce((sum, value) => sum + value, 0);
        await apply({ wallets: [wallet(walletId, total)] });
        await apply({ wish_items: ids.map((id, index) => goal(id, String(index + 1), amounts[index], [add(`in-${id}`, walletId, amounts[index])])) });
        await apply(expense(`out-${walletId}`, deficit, walletId));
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
    await apply({ wallets: [wallet("fixed", 100)] });
    await apply({ wish_items: [goal("goal-f1", "1", 50, [add("f1", "fixed", 50)]), goal("goal-f2", "2", 50, [add("f2", "fixed", 50)])],
        goal_settings: [{ deduction_rule: "fixed_goal", deduction_goal_id: "goal-f2" }] });
    await apply(expense("out-fixed", 70, "fixed"));
    current = await balances();
    assert.equal(current["goal-f2"].deducted, 50);
    assert.equal(current["goal-f1"].deducted, 20);
    const snapshot = (await database.query("select public.load_finance_snapshot() as s")).rows[0].s;
    assert.equal(snapshot.data.goal_settings.deduction_rule, "fixed_goal");

    // A deleted wallet stops counting.
    await apply({}, [{ entity_type: "wallet", entity_id: "prop-a" }]);
    assert.equal((await balances())["prop-a-0"].balance, 0);

    // Completing releases every reservation; it cannot be completed again by another purchase (046).
    const completion = (txId) => ({ ...goal("goal-a", "1", 6000), status: "completed", paid_amount: 10, completed_at: createdAt, completion_transaction_id: txId });
    await apply({ wish_items: [completion("saque")] });
    assert.deepEqual(await walletsOf("goal-a"), []);
    assert.equal((await balances())["goal-a"].balance, 0);
    await apply({ wish_items: [{ ...completion("saque"), paid_amount: 12 }] });
    await expectDatabaseError(() => apply({ wish_items: [completion("out-fixed")] }), "GOAL_ALREADY_COMPLETED");

    // Deleting a goal publishes a goal_balance tombstone to cached clients.
    const beforeDelete = revision;
    await apply({}, [{ entity_type: "wish_item", entity_id: "goal-f1" }]);
    const page = (await database.query("select public.load_finance_changes($1, 50) as c", [beforeDelete])).rows[0].c;
    assert.ok(page.changes.tombstones.some((row) => row.entity_type === "goal_balance" && row.entity_id === "goal-f1"), "goal deletion must tombstone its balance");

    // 054 turned the legacy tagged transfer and reservation into movements.
    await database.exec("reset role");
    const legacyGoal = (await database.query("select movements from public.wish_items where id='legacy-goal'")).rows[0].movements;
    assert.deepEqual(legacyGoal.map((m) => [m.wallet_id, Number(m.amount)]).sort((a, b) => a[1] - b[1]), [["legacy-box", 150], ["legacy-box", 700]]);
    assert.equal((await database.query("select count(*)::int as n from public.transactions where goal_id is not null")).rows[0].n, 0);
    const legacyBalance = (await database.query("select tagged_net, balance from public.goal_balances where goal_id='legacy-goal'")).rows[0];
    assert.deepEqual([Number(legacyBalance.tagged_net), Number(legacyBalance.balance)], [850, 700], "the wallet only holds 700, so 150 is deducted");
    console.log("GOALS OK grants, double completion guard, backfill revision + reload, multi-wallet movements, release, overdrawn/insufficient/invalid guards, deductions (priority, fixed, proportional cents), read-only projection, completion release, goal_balance tombstones, 054 backfill");
}
