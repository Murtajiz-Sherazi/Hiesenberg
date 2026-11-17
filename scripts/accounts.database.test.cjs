const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { randomUUID, createHash, scryptSync } = require("node:crypto");
const { PGlite } = require("@electric-sql/pglite");
const { createLoader } = require("./test-loader.cjs");

test("real PostgreSQL migration, legacy login, user/demo isolation, revocation, quotas and administrative confirmations", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role;",
    );
    await db.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
    const original = {
      goals: [
        {
          id: "original",
          name: "Owner private goal",
          status: "active",
          priority: "high",
          createdAt: new Date().toISOString(),
        },
      ],
      settings: [
        {
          id: "existing",
          key: "private.chat.original",
          value: "PRIVATE OWNER HISTORY",
        },
      ],
      unknownLegacyField: { preserve: true },
    };
    await db.query(
      "update heisenberg_state set data=$1,revision=7 where account_id='owner'",
      [original],
    );
    const migration = fs.readFileSync(
      "supabase/migrations/20261020_accounts.sql",
      "utf8",
    );
    await db.exec(migration);
    await db.exec(migration);
  await db.exec(fs.readFileSync("supabase/migrations/20261023203523_account_session_expiry.sql","utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261023203523_account_session_expiry.sql","utf8"));
    const owner = (
      await db.query(
        "select revision,data from heisenberg_state where account_id='owner'",
      )
    ).rows[0];
    assert.equal(owner.revision, 7);
    assert.deepEqual(owner.data, original);
    const sql = async (name, args) => {
      const entries = Object.entries(args);
      return (
        await db.query(
          `select public.${name}(${entries.map(([key], i) => `${key} => $${i + 1}`).join(",")}) as result`,
          entries.map(([, v]) => v),
        )
      ).rows[0].result;
    };
    let network = 0;
    const legacy = "Existing owner key!73-Private";
    const env = {
      SUPABASE_URL: "https://synthetic.test",
      SUPABASE_SERVICE_ROLE_KEY: "synthetic",
      HEISENBERG_LOOKUP_SECRET: "synthetic-index-secret-longer-than-32",
      HEISENBERG_KEY_SALT: "legacy-test-salt",
      HEISENBERG_KEY_HASH: scryptSync(legacy, "legacy-test-salt", 64).toString(
        "hex",
      ),
    };
    // accountRPC awaits json; materialize SQL errors before returning a mock response.
    const rpcFetch = async (url, options) => {
      assert.equal(new URL(url).hostname, "synthetic.test");
      network++;
      try {
        const result = await sql(
          url.split("/").pop(),
          JSON.parse(options.body),
        );
        return { ok: true, json: async () => result };
      } catch (error) {
        return { ok: false, json: async () => ({ code: error.code }) };
      }
    };
    const modules = createLoader({ env, fetch: rpcFetch });
    const auth = modules("src/lib/accounts/sessions.ts");
    const contexts = modules("src/lib/accounts/context.ts");
    const credentials = modules("src/lib/accounts/goldenKeys.ts");
    const admin = await auth.authenticateKey(legacy);
    assert.equal(admin.account.account_type, "ADMIN");
    const proof = auth.sessionProof(admin.token);
    const req = (token) =>
      new Request("https://test.local/api/goals", {
        headers: { cookie: `heisenberg_session=${token}` },
      });
    const ownerContext = await auth.resolveAccount(req(admin.token));
    const engine = modules("src/ai/actionEngine.ts");
    const conversations = modules("src/application/conversations.ts");
    const service = modules("src/application/heisenbergService.ts");
    const repository = modules(
      "src/infrastructure/jsonFileRepository.ts",
    ).repository;
    const run = (ctx, fn) => contexts.withAccountContext(ctx, fn);
    async function prepare(op, target, payload = {}) {
      return sql("hb_admin_prepare", {
        ...proof,
        p_operation: op,
        p_target: target,
        p_payload: payload,
      });
    }
    async function execute(c, target = c.target ?? "") {
      return sql("hb_admin_execute", {
        ...proof,
        p_confirmation: c.id,
        p_exact_target: target,
      });
    }
    const keys = [
      "X9!Orchid-River-Walk#74",
      "M8!Granite-Cloud-Path#53",
      "D7!Copper-Moon-Sail#82",
    ];
    const accounts = [];
    for (let i = 0; i < 3; i++) {
      const credential = await credentials.hashCredential(keys[i]);
      const payload = {
        display_name: ["User A", "User B", "Fictional shared demo"][i],
        account_type: i === 2 ? "DEMO" : "USER",
        credential,
        permissions: [
          "goals.read",
          "goals.write",
          "calendar.read",
          "calendar.write",
          "research.read",
          "research.execute",
          "professor.chat",
          "professor.actions",
          "memory.read",
          "memory.write",
          "reports.read",
        ],
        usage_limits: {
          chat: 2,
          research: 1,
          estimated_tokens: 1000000,
          storage_bytes: 10000000,
          jobs: 5,
        },
        notes: "Synthetic account",
      };
      if (i === 2)
        payload.seed = modules("src/application/demo.ts").demoState(
          new Date("2026-10-20"),
        );
      const c = await prepare("create", null, payload);
      const result = await execute(c);
      accounts.push(result.accountId);
      await assert.rejects(execute(c));
    }
    assert.equal(
      (await db.query("select count(*)::int as n from hb_accounts")).rows[0].n,
      4,
    );
    const sessions = await Promise.all(
      keys.map((key) => auth.authenticateKey(key)),
    );
    const [a, b, demo] = await Promise.all(
      sessions.map((s) => auth.resolveAccount(req(s.token))),
    );
    for (const [context, label] of [
      [a, "A"],
      [b, "B"],
    ])
      await run(context, async () => {
        const [goal] = await engine.executeHeisenbergActions([
          { action: "create_goal", args: { name: `Private ${label}` } },
        ]);
        const approvedGoal = await modules("src/application/protectedActions.ts").decideProtectedAction(goal.approvalId,"approved");
        const proposals = await engine.executeHeisenbergActions([
          {
            action: "create_mini_goal",
            alias: "m",
            args: { goalId: approvedGoal.executionObjectId, name: "Private stage" },
          },
          {
            action: "create_task",
            args: { miniGoalId: "$m", name: `Private task ${label}` },
          },
          {
            action: "create_memory",
            args: { title: `Memory ${label}`, content: `Secret ${label}` },
          },
          {
            action: "create_research_project",
            args: { title: `Research ${label}` },
          },
        ]);
        for (const proposal of proposals) await modules("src/application/protectedActions.ts").decideProtectedAction(proposal.approvalId,"approved");
        await conversations.createConversation(`Private conversation ${label}`);
      });
    const goalsA = await run(a, () => repository.listGoals()),
      goalsB = await run(b, () => repository.listGoals());
    assert.equal(goalsA[0].name, "Private A");
    assert.equal(goalsB[0].name, "Private B");
    assert.equal(await run(a, () => repository.getGoal(goalsB[0].id)), null);
    assert.equal(
      (await run(ownerContext, () => repository.listGoals()))[0].name,
      "Owner private goal",
    );
    const foreignTask = (
      await run(b, () => repository.listTasksByGoal(goalsB[0].id))
    )[0];
    const blocked = await run(a, () =>
      engine.executeHeisenbergActions([
        { action: "complete_task", args: { taskId: foreignTask.id } },
      ]),
    );
    assert.equal(blocked[0].status, "approval_required");
    await assert.rejects(run(a,()=>modules("src/application/protectedActions.ts").decideProtectedAction(blocked[0].approvalId,"approved")));
    assert.equal(
      (await run(a, () => conversations.listConversations())).length,
      1,
    );
    const foreignThread = (
      await run(b, () => conversations.listConversations())
    )[0];
    await assert.rejects(
      run(a, () => conversations.getConversation(foreignThread.id)),
    );
    const contextA = await run(a, () =>
      modules("src/ai/contextBuilder.ts").buildHeisenbergContext(),
    );
    assert.ok(!JSON.stringify(contextA).includes("Private B"));
    assert.ok(!JSON.stringify(contextA).includes("Owner private"));
    await assert.rejects(
      run(a, () =>
        sql("hb_admin_directory", {
          p_session: a.sessionId,
          p_digest: a.sessionDigest,
        }),
      ),
    );
    await assert.rejects(
      run(demo, () =>
        repository.createGoal({ id: randomUUID(), name: "Cannot write" }),
      ),
    );
    await assert.rejects(
      sql("hb_write_state", {
        p_session: demo.sessionId,
        p_digest: demo.sessionDigest,
        expected_revision: 0,
        new_data: { goals: [] },
      }),
    );
    assert.ok(
      (await run(demo, () => repository.listGoals())).every((g) =>
        g.description.includes("Fictional"),
      ),
    );
    const anotherDemo = await auth.authenticateKey(keys[2]);
    assert.notEqual(anotherDemo.token, sessions[2].token);
    await sql("hb_logout", auth.sessionProof(sessions[2].token));
    assert.ok(await auth.resolveAccount(req(anotherDemo.token)));
    const usage = modules("src/application/aiBudget.ts");
    await run(a, () => usage.reserveAICall("chat"));
    await run(a, () => usage.reserveAICall("chat"));
    await assert.rejects(run(a, () => usage.reserveAICall("chat")));
    assert.equal(
      await sql("hb_own_usage", {
        p_session: b.sessionId,
        p_digest: b.sessionDigest,
      }),
      null,
    );
    await execute(await prepare("suspend", accounts[0]));
    assert.equal(await auth.resolveAccount(req(sessions[0].token)), undefined);
    assert.equal(await auth.authenticateKey(keys[0]), undefined);
    await execute(await prepare("reactivate", accounts[0]));
    assert.ok(await auth.authenticateKey(keys[0]));
    const rotated = "R6!Silver-Forest-Road#25";
    await execute(
      await prepare("rotate", accounts[1], {
        credential: await credentials.hashCredential(rotated),
      }),
    );
    assert.equal(await auth.authenticateKey(keys[1]), undefined);
    assert.equal(await auth.resolveAccount(req(sessions[1].token)), undefined);
    assert.ok(await auth.authenticateKey(rotated));
    const reset = await prepare("reset", accounts[0]);
    assert.equal(reset.counts.goals, 1);
    await assert.rejects(execute(reset, "wrong-account"));
    await execute(reset);
    assert.equal(
      (
        await db.query(
          "select data from heisenberg_state where account_id=$1",
          [accounts[0]],
        )
      ).rows[0].data.goals,
      undefined,
    );
    assert.equal(
      (
        await db.query(
          "select data from heisenberg_state where account_id=$1",
          [accounts[1]],
        )
      ).rows[0].data.goals.length,
      1,
    );
    await assert.rejects(prepare("reset", "owner"));
    const beforeOwner = (
      await db.query(
        "select data from heisenberg_state where account_id='owner'",
      )
    ).rows[0].data;
    assert.deepEqual(beforeOwner, original);
    await db.exec("set role anon");
    await assert.rejects(db.query("select * from public.heisenberg_state"));
    await assert.rejects(
      db.query("select public.hb_session($1,$2)", [
        proof.p_session,
        proof.p_digest,
      ]),
    );
    await db.exec("reset role");
    await db.exec("set role service_role");
    await assert.rejects(db.query("select * from public.hb_credentials"));
    await assert.rejects(
      db.query("select public.heisenberg_compare_and_swap(7,'{}')"),
    );
    await db.exec("reset role");
    // Sessions expire server-side; client-supplied roles and tenant IDs are irrelevant.
    const expired = await auth.authenticateKey(rotated);
    const expiredProof = auth.sessionProof(expired.token);
    await db.query(
      "update hb_sessions set expires_at=now()-interval '1 second' where id=$1",
      [expiredProof.p_session],
    );
    assert.equal(await auth.resolveAccount(req(expired.token)), undefined);
    const sliding=await auth.authenticateKey(rotated);
    const slidingProof=auth.sessionProof(sliding.token);
    await db.query("update hb_sessions set expires_at=now()+interval '1 minute' where id=$1",[slidingProof.p_session]);
    assert.ok(await auth.resolveAccount(req(sliding.token)));
    assert.ok((await db.query("select expires_at>now()+interval '14 minutes' as renewed from hb_sessions where id=$1",[slidingProof.p_session])).rows[0].renewed);
    await db.query("update hb_sessions set created_at=now()-interval '9 hours' where id=$1",[slidingProof.p_session]);
    assert.equal(await auth.resolveAccount(req(sliding.token)),undefined);
    const restricted = await prepare("update", accounts[1], {
      display_name: "User B",
      notes: "No memory or AI writes",
      permissions: ["goals.read", "goals.write"],
      usage_limits: {
        chat: 1,
        research: 0,
        estimated_tokens: 1,
        storage_bytes: 256,
        jobs: 0,
      },
    });
    await execute(restricted);
    const restrictedLogin = await auth.authenticateKey(rotated);
    const restrictedContext = await auth.resolveAccount(
      req(restrictedLogin.token),
    );
    const deniedTools = await run(restrictedContext, () =>
      engine.executeHeisenbergActions([
        { action: "create_memory", args: { title: "No", content: "No" } },
        { action: "create_goal", args: { name: "No action permission" } },
      ]),
    );
    assert.ok(deniedTools.every((result) => result.status === "denied"));
    await assert.rejects(
      run(restrictedContext, () =>
        repository.runTransaction(() =>
          repository.createGoal({
            id: randomUUID(),
            name: "Too large ".repeat(1000),
          }),
        ),
      ),
    );
    await assert.rejects(
      run(ownerContext, () =>
        repository.runTransaction(() =>
          run(restrictedContext, () => repository.listGoals()),
        ),
      ),
    );
    const stale = await prepare("reset", accounts[1]);
    await db.query(
      "update heisenberg_state set revision=revision+1 where account_id=$1",
      [accounts[1]],
    );
    await assert.rejects(execute(stale));
    const expiredConfirmation = await prepare("suspend", accounts[1]);
    await db.query(
      "update hb_admin_confirmations set expires_at=now()-interval '1 second' where id=$1",
      [expiredConfirmation.id],
    );
    await assert.rejects(execute(expiredConfirmation));
    await assert.rejects(credentials.hashCredential(legacy));
    assert.doesNotThrow(() => credentials.assertStrongKey("Ax7!qR9@vT2#"));
    for (const weak of [
      "Ax7!qR9@vT2",
      "password123",
      "a".repeat(24),
      "GoldenKey!1234567890123",
    ])
      assert.throws(() => credentials.assertStrongKey(weak));
    const duplicate = await prepare("create", null, {
      display_name: "Duplicate",
      account_type: "USER",
      credential: await credentials.hashCredential(rotated),
      permissions: ["goals.read"],
      usage_limits: {
        chat: 0,
        research: 0,
        estimated_tokens: 0,
        storage_bytes: 1000,
        jobs: 0,
      },
    });
    await assert.rejects(execute(duplicate));
    const directory = await sql("hb_admin_directory", proof);
    assert.ok(!JSON.stringify(directory).includes("password_hash"));
    assert.ok(!JSON.stringify(directory).includes("PRIVATE OWNER HISTORY"));
    assert.ok(directory.audit.length >= 8);
    const checkpoint = (
      await db.query(
        "select owner_digest=encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex') as same from hb_migration_audit",
        [original],
      )
    ).rows[0];
    assert.equal(checkpoint.same, true);
    assert.ok(network > 20);
  } finally {
    await db.close();
  }
});
