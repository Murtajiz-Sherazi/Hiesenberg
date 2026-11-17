const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createAccountTestServer } = require("./account-test-server.cjs");
async function main() {
  const staging = await createAccountTestServer();
  const base = "http://127.0.0.1:3220";
  const child = spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3220",
    ],
    {
      env: { ...process.env, ...staging.env, NODE_ENV: "production" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let serverErrors = "";
  child.stdout.resume();
  child.stderr.on("data", (c) => (serverErrors += c.toString()));
  let browser;
  try {
    for (let n = 0; n < 100; n++) {
      try {
        if ((await fetch(base + "/login")).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      ...(process.platform === "win32" ? { channel: "chrome" } : {}),
    });
    const admin = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        reducedMotion: "reduce",
      }),
      page = await admin.newPage();
    const errors = [];
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    async function login(context, key) {
      const p = await context.newPage();
      p.setDefaultTimeout(10000);
      await p.goto(base + "/login");
      await p.getByLabel("Golden Key", { exact: true }).fill(key);
      await p.getByRole("button", { name: /Enter your workspace/ }).click();
      await p.waitForURL(base + "/");
      await expect(p.getByLabel("Account identity")).toBeVisible();
      return p;
    }
    // Outages and throttling must never be presented as an incorrect Golden Key.
    await page.goto(base + "/login");
    await page.getByLabel("Golden Key", { exact: true }).fill("Synthetic-login-error-probe!72");
    for (const [status, message] of [
      [503, "Login service is temporarily unavailable. Your key could not be verified. Please try again shortly."],
      [429, "Too many login attempts. Wait 2 minute(s) before trying again."],
      [401, "Golden Key not accepted. Check that you are using the correct key for this site."],
    ]) {
      await page.route("**/api/auth/login", route => route.fulfill({status,headers:{"Retry-After":"120"},json:{error:"Synthetic private provider detail"}}));
      await page.getByRole("button", { name: /Enter your workspace/ }).click();
      await expect(page.locator('.login-card [role="alert"]')).toHaveText(message);
      await page.unroute("**/api/auth/login");
    }
    await page.close();
    const owner = await login(admin, staging.key);
    await expect(
      owner.getByRole("link", { name: /Admin Control Center/ }),
    ).toBeVisible();
    await owner.getByRole("link", { name: /Admin Control Center/ }).click();
    await expect(
      owner.getByRole("heading", { name: "Admin Control Center." }),
    ).toBeVisible();
    const uncleKey = "U8!Marble-River-Bridge#59";
    await owner.getByLabel("Account name", { exact: true }).fill("Uncle");
    await owner.getByLabel("Chosen Golden Key", { exact: true }).fill(uncleKey);
    await owner
      .getByLabel("Your ADMIN Golden Key", { exact: true })
      .fill(staging.key);
    await owner
      .getByRole("button", { name: "Verify and preview", exact: true })
      .click();
    await expect(
      owner.getByRole("heading", { name: "Review and confirm" }),
    ).toBeVisible();
    await expect(
      owner.getByLabel("Your ADMIN Golden Key", { exact: true }),
    ).toHaveValue("");
    await owner
      .getByLabel("Your ADMIN Golden Key", { exact: true })
      .fill(staging.key);
    await owner
      .getByRole("button", { name: "Verify and execute", exact: true })
      .click();
    await expect(
      owner.getByRole("heading", { name: "Uncle", exact: true }),
    ).toBeVisible();
    await owner.screenshot({
      path: "artifacts/accounts-admin-desktop.png",
      fullPage: true,
    });
    const directory = await (
      await admin.request.get(base + "/api/admin/accounts")
    ).json();
    const uncle = directory.accounts.find((a) => a.display_name === "Uncle");
    assert.ok(uncle);
    const userA = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      }),
      a = await login(userA, uncleKey);
    await expect(
      a.getByRole("link", { name: /Admin Control Center/ }),
    ).toHaveCount(0);
    assert.equal(
      (await userA.request.get(base + "/api/admin/accounts")).status(),
      403,
    );
    assert.equal(
      (
        await userA.request.get(
          base + "/api/goals/" + staging.original.goals[0].id + "/progress",
        )
      ).status(),
      404,
    );
    let response = await userA.request.post(base + "/api/goals", {
      data: { name: "Uncle private goal", account_id: "owner" },
    });
    assert.equal(response.status(), 201);
    const ownGoal = await response.json();
    const ownList = await (await userA.request.get(base + "/api/goals")).json();
    assert.equal(ownList.length, 1);
    assert.equal(ownList[0].name, "Uncle private goal");
    const ownerList = await (
      await admin.request.get(base + "/api/goals")
    ).json();
    assert.equal(ownerList.length, 1);
    assert.equal(ownerList[0].name, staging.original.goals[0].name);
    assert.equal(
      (
        await userA.request.post(base + "/api/goals", {
          headers: { origin: "https://malicious.test" },
          data: { name: "CSRF" },
        })
      ).status(),
      403,
    );
    const adminOp = async (operation, target, extra = {}) => {
      staging.clearLimits();
      let r = await admin.request.post(base + "/api/admin/accounts", {
        data: {
          phase: "prepare",
          operation,
          target,
          key: staging.key,
          ...extra,
        },
      });
      assert.equal(r.status(), 200, await r.text());
      const confirmation = await r.json();
      r = await admin.request.post(base + "/api/admin/accounts", {
        data: {
          phase: "execute",
          confirmationId: confirmation.id,
          exactTarget: target ?? "",
          key: staging.key,
        },
      });
      assert.equal(r.status(), 200, await r.text());
      return { confirmation, result: await r.json() };
    };
    const permissions = [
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
    ];
    const config = {
      display_name: "User B",
      account_type: "USER",
      chosenKey: "B7!Granite-Night-Trail#64",
      notes: "Synthetic account",
      permissions,
      usage_limits: {
        chat: 5,
        research: 2,
        estimated_tokens: 1000000,
        storage_bytes: 5000000,
        jobs: 10,
      },
    };
    const bResult = await adminOp("create", undefined, config);
    const userB = await browser.newContext();
    await login(userB, config.chosenKey);
    assert.equal(
      (
        await userB.request.get(base + "/api/goals/" + ownGoal.id + "/progress")
      ).status(),
      404,
    );
    assert.equal(
      (
        await userB.request.post(base + "/api/approvals/foreign/decide", {
          data: { status: "approved", key: uncleKey },
        })
      ).status(),
      401,
    );
    const demoKey = "orbit7";
    staging.clearLimits();
    const blankDemo=await admin.request.post(base+'/api/admin/accounts',{data:{phase:'demo_create',display_name:'Blank',chosenKey:' ',acceptWeakKey:true}});
    assert.equal(blankDemo.status(),400);
    const duplicateDemo=await admin.request.post(base+'/api/admin/accounts',{data:{phase:'demo_create',display_name:'Duplicate',chosenKey:uncleKey}});
    assert.equal(duplicateDemo.status(),409);
    await owner.reload();
    const demoPanel=owner.locator('#demo-access');
    await demoPanel.getByLabel('Demo name',{exact:true}).fill('Fictional showcase');
    await demoPanel.getByLabel('Demo password',{exact:true}).fill(demoKey);
    await expect(demoPanel.getByText(/easy to guess/)).toBeVisible();
    // A rejected request preserves both entries, then the same form can succeed.
    await owner.route('**/api/admin/accounts',route=>route.request().method()==='POST' ? route.fulfill({status:503,json:{error:'Synthetic temporary outage'}}) : route.continue());
    await demoPanel.getByLabel('I accept this weak password for the demo.').check();
    await demoPanel.getByRole('button',{name:'Create demo',exact:true}).click();
    await expect(demoPanel.getByRole('alert')).toHaveText('Synthetic temporary outage');
    await expect(demoPanel.getByLabel('Demo password',{exact:true})).toHaveValue(demoKey);
    await owner.unroute('**/api/admin/accounts');
    staging.clearLimits();
    await demoPanel.getByRole('button',{name:'Create demo',exact:true}).click();
    await expect(demoPanel.getByRole('status')).toHaveText('Demo created. Sign in using the password you chose.');
    const demoDirectory=await (await admin.request.get(base+'/api/admin/accounts')).json();
    const demoResult={result:{accountId:demoDirectory.accounts.find(a=>a.account_type==='DEMO').id}};
    const existing=await admin.request.post(base+'/api/admin/accounts',{data:{phase:'demo_create',display_name:'Overwrite attempt',chosenKey:'different7',acceptWeakKey:true}});
    assert.equal((await existing.json()).existing,true);
    assert.equal((await userA.request.post(base+'/api/admin/accounts',{data:{phase:'demo_create'}})).status(),403);
    const d1 = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        reducedMotion: "reduce",
      }),
      d2 = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
    const demo = await login(d1, demoKey),
      demo2 = await login(d2, demoKey);
    await expect(
      demo.getByText("DEMO EXPERIENCE — FICTIONAL DATA", { exact: true }),
    ).toBeVisible();
    assert.notEqual(
      (await d1.cookies())[0].value,
      (await d2.cookies())[0].value,
    );
    const before = await staging.db.query(
      "select revision,data from heisenberg_state where account_id=$1",
      [demoResult.result.accountId],
    );
    const paths = require("node:fs")
      .readdirSync("src/app/api", { recursive: true })
      .filter((p) => /route\.ts$/.test(p))
      .map(
        (p) =>
          "/api/" +
          p
            .replaceAll("\\", "/")
            .replace(/\/route\.ts$/, "")
            .replace(/\[[^\]]+\]/g, "foreign"),
      )
      .filter((p) => !p.startsWith("/api/auth/"));
    for (const route of paths) {
      const result = await d1.request.post(base + route, {
        data: { name: "Must not persist", message: "Do not call AI" },
      });
      assert.ok(
        [403, 405].includes(result.status()),
        route + ": " + result.status(),
      );
    }
    const after = await staging.db.query(
      "select revision,data from heisenberg_state where account_id=$1",
      [demoResult.result.accountId],
    );
    assert.deepEqual(before.rows, after.rows);
    await demo.getByRole("button", { name: /Explore Professor/ }).click();
    await expect(
      demo.getByLabel("Scripted Professor demonstration"),
    ).toBeVisible();
    await expect(demo.getByText(/I am Professor Heisenberg, your thinking partner/)).toBeVisible();
    await expect(demo.getByText(/your yes or no is the final decision/)).toBeVisible();
    await expect(demo.getByRole('button',{name:'Who are you, Professor Heisenberg?',exact:true})).toBeVisible();
    await demo
      .getByRole("button", { name: "What happens when I request deletion?" })
      .click();
    await expect(demo.getByText(/SIMULATED APPROVAL:/)).toBeVisible();
    await demo2.getByRole("button", { name: /Explore Professor/ }).click();
    await expect(demo2.getByText(/SIMULATED APPROVAL:/)).toHaveCount(0);
    await demo.screenshot({ path: "artifacts/accounts-demo-desktop.png" });
    await demo2.screenshot({ path: "artifacts/accounts-demo-mobile.png" });
    assert.equal(
      await demo2.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await adminOp("suspend", uncle.id);
    assert.equal((await userA.request.get(base + "/api/goals")).status(), 401);
    await adminOp("reactivate", uncle.id);
    staging.clearLimits();
    await login(userA, uncleKey);
    const newKey = "N5!Silver-Glacier-Route#83";
    await adminOp("rotate", uncle.id, { chosenKey: newKey });
    assert.equal((await userA.request.get(base + "/api/goals")).status(), 401);
    assert.equal(
      (
        await userA.request.post(base + "/api/auth/login", {
          data: { key: uncleKey },
        })
      ).status(),
      401,
    );
    staging.clearLimits();
    await login(userA, newKey);
    const reset = await adminOp("reset", uncle.id);
    assert.equal(reset.confirmation.counts.goals, 1);
    staging.clearLimits();
    await login(userA, newKey);
    assert.equal(
      (await (await userA.request.get(base + "/api/goals")).json()).length,
      0,
    );
    assert.equal(
      (await (await admin.request.get(base + "/api/goals")).json())[0].name,
      "Synthetic owner private goal",
    );
    const beforeDemoReset = (
      await staging.db.query(
        "select revision from heisenberg_state where account_id=$1",
        [bResult.result.accountId],
      )
    ).rows[0].revision;
    await adminOp("reset_demo", demoResult.result.accountId);
    assert.equal(
      (
        await staging.db.query(
          "select revision from heisenberg_state where account_id=$1",
          [bResult.result.accountId],
        )
      ).rows[0].revision,
      beforeDemoReset,
    );
    staging.clearLimits();
    await owner.reload();
    await demoPanel.getByRole('button',{name:'Change demo password',exact:true}).click();
    await demoPanel.getByLabel('Demo password',{exact:true}).fill('cloud8');
    await demoPanel.getByLabel('I accept this weak password for the demo.').check();
    await demoPanel.getByLabel('Admin Golden Key',{exact:true}).fill(staging.key);
    await demoPanel.getByRole('button',{name:'Review change',exact:true}).click();
    await expect(demoPanel.getByText(/Confirm replacing the demo password/)).toBeVisible();
    await demoPanel.getByRole('button',{name:'Confirm change',exact:true}).click();
    await expect(demoPanel.getByRole('status')).toHaveText('Demo password changed and access activated.');
    const rotatedDemoContext=await browser.newContext();
    await login(rotatedDemoContext,'cloud8');
    staging.clearLimits();
    await demoPanel.getByRole('button',{name:'Reset demo data',exact:true}).click();
    await demoPanel.getByLabel('Admin Golden Key',{exact:true}).fill(staging.key);
    await demoPanel.getByRole('button',{name:'Review change',exact:true}).click();
    await expect(demoPanel.getByText(/Confirm replacing this demo/)).toBeVisible();
    await demoPanel.getByRole('button',{name:'Confirm change',exact:true}).click();
    await expect(demoPanel.getByRole('status')).toHaveText('Demo sample data reset. Its password is unchanged.');
    await rotatedDemoContext.close();
    // A different key used in another tab must remove the previous account's cached UI.
    staging.clearLimits();
    await login(admin,newKey);
    await owner.waitForURL(base+"/");
    await expect(owner.getByRole("heading",{name:"Admin Control Center."})).toHaveCount(0);
    await expect(owner.locator(".account-identity").getByText("Uncle",{exact:true})).toBeVisible();
    assert.deepEqual(errors, []);
    console.log(
      `PASS: real PostgreSQL + production HTTP/browser multi-account acceptance; ${paths.length} demo mutation endpoints blocked; legacy admin, chosen user/demo keys, account isolation, CSRF, independent demo sessions, rotation, suspension, reactivation and scoped resets.`,
    );
  } catch (error) {
    console.error(serverErrors.slice(-2000));
    throw error;
  } finally {
    await browser?.close();
    if (child.exitCode === null) {
      const exited = new Promise((r) => child.once("exit", r));
      child.kill();
      await exited;
    }
    await staging.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
