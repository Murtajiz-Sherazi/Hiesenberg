// Production HTTP + browser regression against a disposable Supabase REST mock.
// All credentials are synthetic. No production service is contacted.
const { chromium, expect } = require("@playwright/test");
const { createServer } = require("node:http");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const fs = require("node:fs");

async function main() {
  fs.mkdirSync("artifacts", { recursive: true });
  const limits=await require("./account-test-server.cjs").createAccountTestServer();
  let state = { revision: 0, data: {} };
  const database = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.headers.apikey !== "test-only-service-key") {
      res.statusCode = 401;
      res.end("{}");
      return;
    }
    if (
      req.method === "POST" &&
      req.url === "/rest/v1/rpc/hb_write_state"
    ) {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      const matches = body.expected_revision === state.revision;
      if (matches)
        state = { revision: state.revision + 1, data: body.new_data };
      res.end(JSON.stringify(matches));
    } else if (req.url === "/rest/v1/rpc/hb_read_state") res.end(JSON.stringify(state));
    else if(req.url === "/rest/v1/rpc/hb_session") res.end(JSON.stringify({id:"owner",display_name:"Synthetic Owner",account_type:"ADMIN",status:"active",credential_version:1,permissions:[],usage_limits:{chat:1000,research:50,storage_bytes:50000000,jobs:250,estimated_tokens:10000000}}));
    else if(req.url === "/rest/v1/rpc/hb_own_usage") res.end("null");
    else if(req.url === "/rest/v1/rpc/hb_reserve_usage") res.end("{}");
    else {
      res.statusCode = 404;
      res.end("{}");
    }
  });
  await new Promise((resolve) => database.listen(0, "127.0.0.1", resolve));
  const port = "3218";
  const base = `http://127.0.0.1:${port}`;
  const secret = "synthetic-browser-test-session-secret-longer-than-32";
  const child = spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      port,
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        TZ: "UTC",
        VERCEL: "0",
        SUPABASE_URL: `http://127.0.0.1:${database.address().port}`,
        SUPABASE_SERVICE_ROLE_KEY: "test-only-service-key",
        GEMINI_API_KEY: "",
        UPSTASH_REDIS_REST_URL: limits.env.UPSTASH_REDIS_REST_URL,
        NODE_EXTRA_CA_CERTS: limits.env.NODE_EXTRA_CA_CERTS,
        UPSTASH_REDIS_REST_TOKEN: limits.env.UPSTASH_REDIS_REST_TOKEN,
        HEISENBERG_SESSION_SECRET: secret,
        HEISENBERG_KEY_SALT: "",
        HEISENBERG_KEY_HASH: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.resume();
  child.stderr.resume();
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error("Production test server exited");
      try {
        if ((await fetch(base + "/login")).status === 200) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, "Production server ready");
    browser = await chromium.launch({
      headless: true,
      ...(process.platform === "win32" ? { channel: "chrome" } : {}),
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      timezoneId: "Asia/Dubai",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base);
    await page.waitForURL("**/login");
    await context.addCookies([
      {
        name: "heisenberg_session",
        value: `v2.11111111-1111-4111-8111-111111111111.${"a".repeat(64)}`,
        url: base,
        httpOnly: true,
        sameSite: "Strict",
      },
    ]);
    await page.goto(base);
    const clock = page.locator(".ambient-timepiece");
    await expect(page.locator('html')).toHaveAttribute('data-motion','minimal');
    await expect(page.locator('.scene-canvas canvas')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'R&D',exact:true})).toHaveCount(0);
    await expect(clock).toBeVisible();
    await expect(clock).toHaveAttribute("aria-hidden", "true");
    await expect(clock).toHaveCSS("pointer-events", "none");
    await expect(clock.locator(".timepiece-mark")).toHaveCount(60);
    await expect(clock.locator(".timepiece-second")).toBeHidden();
    await expect(clock.locator(".timepiece-minute")).toHaveCSS("animation-name", "none");
    assert.ok(Number(await clock.evaluate(node => getComputedStyle(node).opacity)) <= 0.1);
    const edgeBanner = page.locator(".professor-launcher");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(23, 28, 35)",
    );
    const pinkStyles = await page.evaluate(() => {
      const found = [];
      const walk = (rules) => {
        for (const rule of rules) {
          if (rule.cssRules) walk(rule.cssRules);
          if (!rule.style) continue;
          for (const property of rule.style) {
            const value = rule.style.getPropertyValue(property);
            for (const match of value.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) {
              const [r, g, b] = match.slice(1).map(Number);
              const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
              if (delta < 8) continue;
              let hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
              hue = (hue * 60 + 360) % 360;
              if (hue >= 280 && hue <= 355) found.push(rule.selectorText + ': ' + property + ': ' + value);
            }
          }
        }
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules);
      return found;
    });
    assert.deepEqual(pinkStyles, [], "No pink or magenta colors in shipped stylesheets");
    await page.mouse.move(400, 200);
    await expect(edgeBanner).toHaveCSS("opacity", "0.18");
    assert.ok(
      Math.abs((await edgeBanner.boundingBox()).width - 1440) < 2,
      "Professor banner spans the viewport",
    );
    await edgeBanner.hover();
    await expect(edgeBanner).toHaveCSS("opacity", "1");
    await edgeBanner.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await page.mouse.move(400, 200);
    await expect(edgeBanner).toBeFocused();
    await expect(edgeBanner).toHaveCSS("opacity", "1");
    await edgeBanner.press("Enter");
    await expect(page.locator("#professor-workspace")).toBeVisible();
    await expect(page.locator(".chat-messages")).toHaveCSS(
      "background-color",
      "rgb(27, 36, 48)",
    );
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
    await page.getByRole("button", { name: "Goals", exact: true }).click();
    await page
      .getByRole("button", { name: "+ Create goal", exact: true })
      .click();
    await page
      .locator(".modal-card")
      .getByLabel("Name", { exact: true })
      .fill("Browser regression goal");
    const goalCreated = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/goals") &&
        response.request().method() === "POST",
    );
    await page
      .locator(".modal-card")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    assert.equal(
      (await goalCreated).status(),
      201,
      "Same-origin goal creation succeeds",
    );
    if (await page.locator(".back-link").isVisible())
      await page.locator(".back-link").click();
    await page
      .locator(".goal-card")
      .filter({ hasText: "Browser regression goal" })
      .click();
    await page
      .getByRole("button", { name: "+ Add milestone", exact: true })
      .click();
    await page
      .locator(".modal-card")
      .getByLabel("Name", { exact: true })
      .fill("Browser milestone");
    await page
      .locator(".modal-card")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    await page.getByRole("button", { name: "+ Task", exact: true }).click();
    await page
      .locator(".modal-card")
      .getByLabel("Name", { exact: true })
      .fill("Browser completion task");
    await page
      .locator(".modal-card")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Command Center", exact: true })
      .click();
    await expect(page.locator(".digital-clock")).toHaveText(
      /\d{2}:\d{2}:\d{2}/,
    );
    const clockText = await page.locator(".digital-clock").innerText();
    await expect(page.locator(".digital-clock")).not.toHaveText(clockText);
    await page.locator("#workspace-command .pie-slice").first().press("Enter");
    await expect(page.locator(".goal-detail-top")).toBeInViewport();
    await page.locator("#workspace-goals .pie-slice").first().press("Enter");
    await expect(page.locator(".milestone")).toBeInViewport();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await page
      .locator(".calendar-event")
      .filter({ hasText: "Task created" })
      .click();
    await expect(page.locator("#workspace-goals .task-item")).toBeInViewport();
    await expect(page.locator(".navigation .active")).toHaveText("Goals");
    await page.locator(".goal-detail-top").screenshot({
      path: "artifacts/spatial-goal.png",
      style: ".topbar,.professor-dock{visibility:hidden!important}",
    });
    const taskLink = page.url();
    assert.ok(taskLink.includes("#task-"), "Calendar writes a deep link");
    await page.reload();
    await expect(page.locator("#workspace-goals .task-item")).toBeInViewport();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await page.getByRole("button", { name: "Week", exact: true }).click();
    assert.equal(await page.locator(".calendar-day").count(), 7);
    await page.getByRole("button", { name: "Next week", exact: true }).click();
    await page
      .getByRole("button", { name: "Previous week", exact: true })
      .click();
    await page.getByRole("button", { name: "Day", exact: true }).click();
    assert.equal(await page.locator(".calendar-day").count(), 1);
    await page.getByRole("button", { name: "Timeline", exact: true }).click();
    assert.ok((await page.locator(".timeline-entry").count()) > 0);
    await page.getByRole("button", { name: "Month", exact: true }).click();
    await page.getByRole("button", { name: "Goals", exact: true }).click();
    await page.goBack();
    await expect(page).toHaveURL(/#workspace-calendar$/);
    await expect(page.locator(".navigation .active")).toHaveText("Calendar");
    await page.goForward();
    await expect(page.locator(".navigation .active")).toHaveText("Goals");
    const goalEditor = page.locator(".goal-detail-top .record-editor");
    await goalEditor.locator("summary").click();
    await goalEditor
      .getByLabel("Description", { exact: true })
      .fill("Edited in the spatial goal workspace");
    await goalEditor
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(page.locator(".goal-detail-top")).toContainText(
      "Edited in the spatial goal workspace",
    );
    await goalEditor.locator("summary").click();
    await page
      .locator("#workspace-goals")
      .getByRole("button", { name: "Complete", exact: true })
      .click();
    await page
      .locator(".goal-detail-top .progress-ring-inner")
      .getByText("100%", { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Reopen task", exact: true })
      .click();
    await page
      .locator(".goal-detail-top .progress-ring-inner")
      .getByText("0%", { exact: true })
      .waitFor();
    await page
      .locator("#workspace-goals")
      .getByRole("button", { name: "Complete", exact: true })
      .click();
    await page
      .locator(".goal-detail-top .progress-ring-inner")
      .getByText("100%", { exact: true })
      .waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Goals", exact: true }).click();
    if (await page.locator(".back-link").isVisible())
      await page.locator(".back-link").click();
    await page
      .locator(".goal-card")
      .filter({ hasText: "Browser regression goal" })
      .click();
    await page
      .locator(".goal-detail-top .progress-ring-inner")
      .getByText("100%", { exact: true })
      .waitFor();
    await page
      .locator("#workspace-goals")
      .getByText("Evidence & notes", { exact: true })
      .click();
    await page
      .getByLabel("Completion evidence")
      .fill("Synthetic completion evidence");
    await page
      .getByRole("button", { name: "Save evidence", exact: true })
      .click();
    await page
      .locator("#workspace-goals")
      .getByText("Synthetic completion evidence", { exact: true })
      .waitFor();
    await page.getByRole("button", { name: /Ask the Professor/ }).click();
    const composer = page.getByRole("textbox", {
      name: "Message Professor Heisenberg",
    });
    await composer.fill("First line");
    await composer.press("Shift+Enter");
    await composer.press("End");
    await composer.type("Second line");
    assert.equal(await composer.inputValue(), "First line\nSecond line");
    await expect(
      page.getByRole("button", { name: "Send message", exact: true }),
    ).toBeEnabled();
    await composer.press("Enter");
    await page.getByRole("button", { name: "Retry saved message" }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: /Ask the Professor/ }).click();
    await page
      .locator(".message-content")
      .getByText("First line\nSecond line", { exact: true })
      .waitFor();
    await page.getByLabel("Attach text file").setInputFiles({name:"notes.md",mimeType:"text/markdown",buffer:Buffer.from("Synthetic attachment")});
    await expect(composer).toHaveValue(/Synthetic attachment/);
    const draft=await composer.inputValue();
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent("heisenberg:locked")));
    await expect(page.getByRole("dialog",{name:"Welcome back."})).toBeVisible();
    await page.screenshot({path:"artifacts/session-lock.png"});
    await page.route("**/api/auth/login",route=>route.fulfill({json:{ok:true,accountId:"owner"}}));
    await page.getByLabel("Golden Key to unlock").fill("synthetic-local-test-key");
    await page.getByRole("button",{name:"Unlock workspace"}).click();
    await expect(page.getByRole("dialog",{name:"Welcome back."})).toHaveCount(0);
    await expect(composer).toHaveValue(draft);
    await page.unroute("**/api/auth/login");
    await page.getByLabel("AI response depth").selectOption("fast");
    await page.route("**/api/ai/chat",async route=>{
      const request=route.request().postDataJSON();
      assert.equal(request.mode,"fast");
      assert.match(request.message,/Synthetic attachment/);
      const saved=await (await context.request.get(base+"/api/conversations/"+request.threadId)).json();
      saved.messages=[{id:request.requestId,role:"user",content:request.message,status:"sent",createdAt:new Date().toISOString()},{id:"synthetic-reply",role:"assistant",content:"Synthetic saved reply",status:"sent",createdAt:new Date().toISOString()}];
      await route.fulfill({json:{thread:saved}});
    });
    await page.route("**/api/approvals",route=>route.fulfill({status:503,json:{error:"Synthetic refresh outage"}}));
    await composer.press("Enter");
    await expect(page.getByText("Synthetic saved reply",{exact:true})).toBeVisible();
    await expect(page.getByText(/Your reply is saved/)).toBeVisible();
    await expect(page.getByRole("button",{name:"Retry saved message"})).toHaveCount(0);
    await page.unroute("**/api/ai/chat");
    await page.unroute("**/api/approvals");
    const followupPage = await context.newPage();
    let accountabilityReady = false, savedSettings;
    const followupSettings = {enabled:false,timezone:'Asia/Dubai',intensity:'balanced',workStart:'09:00',workEnd:'22:00',daysOff:[],quietStart:'00:00',quietEnd:'08:00',dailyCap:6,intervalMinutes:120,priorityGoals:[]};
    await followupPage.route('**/api/admin/telegram', async route => {
      if (route.request().method() === 'POST') { savedSettings = route.request().postDataJSON(); return route.fulfill({json:{saved:true}}); }
      return route.fulfill({json:{ready:true,accountabilityReady,settings:followupSettings,telegram:{linked:true},conversations:[],deliveries:[]}});
    });
    await followupPage.goto(base+'/connect/telegram');
    await expect(followupPage.getByLabel('Enable proactive conversations')).toBeDisabled();
    accountabilityReady = true;
    await followupPage.getByRole('button',{name:'Refresh connection status'}).click();
    await expect(followupPage.getByLabel('Enable proactive conversations')).toBeEnabled();
    await followupPage.getByLabel('Enable proactive conversations').check();
    await followupPage.getByLabel('Maximum proactive messages per day').fill('4');
    await followupPage.getByLabel('Verify your Golden Key').fill('synthetic-key');
    await followupPage.getByRole('button',{name:'Save follow-up settings'}).click();
    await expect(followupPage.getByRole('status')).toHaveText('Follow-up settings saved.');
    assert.equal(savedSettings.operation,'accountability');assert.equal(savedSettings.settings.enabled,true);assert.equal(savedSettings.settings.dailyCap,4);
    await followupPage.screenshot({path:'artifacts/accountability-desktop.png',fullPage:true});
    await followupPage.setViewportSize({width:390,height:844});
    assert.equal(await followupPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Follow-up controls fit mobile');
    await followupPage.screenshot({path:'artifacts/accountability-mobile.png',fullPage:true});
    await followupPage.close();
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
    await page.getByRole("button", {name:"More features",exact:true}).click();
    await page
      .getByRole("button", { name: "Reality Check", exact: true })
      .click();
    await page
      .locator("#workspace-reality .intelligence-workspace")
      .getByRole("heading", { name: "Reality Check", exact: true, level: 2 })
      .waitFor();
    await page
      .getByText("1 of 1 required tasks complete", { exact: false })
      .waitFor();
    await page.getByRole("button", { name: "R&D", exact: true }).click();
    await page
      .getByRole("button", { name: "+ New research", exact: true })
      .click();
    await page
      .locator(".modal-card")
      .getByLabel("Title", { exact: true })
      .fill("Browser research");
    await page
      .locator(".modal-card")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Open report ↗", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Current evidence digest", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await page.getByRole("button", { name: "Today", exact: true }).click();
    await page
      .locator(".calendar-event")
      .filter({ hasText: "Research created" })
      .click();
    await expect(page.locator(".research-record")).toBeInViewport();
    await page.getByRole("button", { name: "Reports", exact: true }).click();
    await page
      .getByRole("button", { name: "Save report snapshot", exact: true })
      .click();
    await page.getByText("1 completed tasks", { exact: false }).waitFor();
    await page
      .getByRole("button", { name: "Notifications", exact: true })
      .click();
    await page.getByRole("heading", { name: /Daily check-in/ }).waitFor();
    await page
      .locator("#workspace-notifications")
      .getByRole("button", { name: "Refresh", exact: true })
      .click();
    assert.equal(
      await page.getByRole("heading", { name: /Daily check-in/ }).count(),
      1,
    );
    await page.getByRole("button", { name: "Ideas", exact: true }).click();
    await page.getByLabel("Capture an idea").fill("Browser idea");
    await page.getByRole("button", { name: "Save idea", exact: true }).click();
    await page
      .getByLabel("First action within 24 hours")
      .fill("Validate the idea with evidence");
    await page
      .getByRole("button", { name: "Convert to goal", exact: true })
      .click();
    await page.getByText("converted:", { exact: true }).waitFor();
    assert.equal(
      state.data.ideas[0].convertedGoalId,
      state.data.goals.find((goal) => goal.name === "Browser idea").id,
    );
    const memory = await context.request.post(base + "/api/memory", {
      data: {
        title: "Browser memory",
        content: "Original content",
        scope: "global",
        strength: "moderate",
      },
    });
    assert.equal(memory.status(), 201);
    // An external API mutation must be refreshed explicitly; navigation no longer reloads the entire dashboard.
    await page.reload();
    await page.getByRole("button", { name: "Memory", exact: true }).click();
    await page.getByRole("button", {name:"More features",exact:true}).click();
    await page.getByText("Correct this memory", { exact: true }).click();
    await page.getByLabel("Memory content").fill("Corrected browser memory");
    await page.getByLabel("Memory type",{exact:true}).selectOption("interaction");
    await page.getByLabel("What supports this memory?",{exact:true}).selectOption("preference");
    const memorySaved = page.waitForResponse(
      (response) =>
        response.url().includes("/api/memory/") &&
        response.request().method() === "PATCH",
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    assert.equal(
      (await memorySaved).status(),
      200,
      "Memory correction is confirmed by backend",
    );
    await page
      .locator("#workspace-memory p")
      .getByText("Corrected browser memory", { exact: true })
      .waitFor();
    assert.equal(state.data.memories[0].content, "Corrected browser memory");
    assert.equal(state.data.memories[0].knowledge.kind,"interaction");
    assert.equal(state.data.memories[0].knowledge.certainty,"preference");
    assert.equal(state.data.memories[0].knowledge.history[0].content,"Original content");
    for (const excluded of [true,false]) {
      await page.getByLabel("Never Learn / exclude from Professor").setChecked(excluded);
      const privacySaved=page.waitForResponse(r=>r.url().includes("/api/memory/")&&r.request().method()==="PATCH");
      await page.getByRole("button",{name:"Save",exact:true}).click();
      assert.equal((await privacySaved).status(),200);
      await expect(page.getByRole("button",{name:"Save",exact:true})).toBeEnabled();
      assert.equal(state.data.memories[0].neverLearn,excluded);
    }
    await page
      .getByRole("button", { name: "Notifications", exact: true })
      .click();
    await page.getByRole("heading", { name: /Daily check-in/ }).waitFor();
    await page
      .getByRole("button", { name: "Quick capture", exact: true })
      .click();
    await page
      .getByLabel("Your thought", { exact: true })
      .fill("A quick synthetic thought");
    await page
      .getByRole("button", { name: "Save to inbox ↗", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Captured in your inbox." }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close quick capture", exact: true })
      .click();
    assert.ok(
      state.data.inboxItems.some(
        (item) => item.title === "A quick synthetic thought",
      ),
      "Quick capture saves through existing inbox endpoint",
    );
    await page.getByRole("button", { name: "Patterns", exact: true }).click();
    await page
      .locator(".pattern-bars button")
      .filter({ hasText: "Browser regression goal" })
      .click();
    await expect(page.locator(".pattern-detail")).toContainText(
      "1 completed tasks",
    );
    await page
      .getByRole("img", {
        name: "Daily recorded task completions in the selected range",
      })
      .waitFor();
    await page.getByRole("button", { name: "Memory", exact: true }).click();
    await page
      .getByLabel("Search memory", { exact: true })
      .fill("does not exist");
    await expect(
      page.locator("#workspace-memory .record-stack .record"),
    ).toHaveCount(0);
    await page
      .getByLabel("Search memory", { exact: true })
      .fill("Corrected browser memory");
    await expect(
      page.locator("#workspace-memory .record-stack .record"),
    ).toHaveCount(1);
    await page.getByLabel("Search memory", { exact: true }).fill("");
    fs.mkdirSync("artifacts", { recursive: true });
    await page
      .getByRole("button", { name: "Command Center", exact: true })
      .click();
    await expect(page.locator("#workspace-command")).toBeInViewport();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await page.screenshot({ path: "artifacts/browser-desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /Ask the Professor/ }).click();
    await composer.waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "No mobile horizontal overflow",
    );
    await page.screenshot({
      path: "artifacts/browser-mobile.png",
      fullPage: false,
    });
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
    await page
      .getByRole("button", { name: "Command Center", exact: true })
      .click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(page.locator(".arrival-copy h1")).toBeInViewport();
    await page.screenshot({
      path: "artifacts/spatial-mobile.png",
      fullPage: false,
    });
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await expect(page.locator(".calendar-stage")).toBeInViewport();
    await page.locator(".calendar-stage").screenshot({
      path: "artifacts/spatial-calendar-mobile.png",
      animations: "disabled",
      style: ".topbar,.professor-dock{visibility:hidden!important}",
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByLabel("Animation intensity")).toHaveValue("minimal");
    await page.getByRole("button", {name:"Enable animation",exact:true}).click();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(clock.locator(".timepiece-second")).toBeVisible();
    await expect(clock.locator(".timepiece-second")).toHaveCSS("animation-name", "timepiece-turn");
    const secondAngle = await clock.locator(".timepiece-second").evaluate(node => getComputedStyle(node).transform);
    await expect.poll(() => clock.locator(".timepiece-second").evaluate(node => getComputedStyle(node).transform)).not.toBe(secondAngle);
    await page.getByLabel("Cursor particle trail").uncheck();
    await page.reload();
    await expect(page.getByLabel("Animation intensity")).toHaveValue("full");
    await expect(page.getByLabel("Cursor particle trail")).not.toBeChecked();
    await page.getByLabel("Cursor particle trail").check();
    await page.keyboard.press("Control+k");
    await page.getByLabel("Find a chapter").fill("command");
    await page
      .locator(".chapter-menu")
      .getByRole("button", { name: /Command Center/ })
      .click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(page.locator(".scene-canvas canvas")).toHaveCount(1);
    await page.locator(".scene-canvas").press("ArrowRight");
    await page.locator(".scene-canvas").press("Home");
    const performanceSample = await page.evaluate(async () => {
      const stamps = [];
      await new Promise((resolve) => {
        function sample(t) {
          stamps.push(t);
          if (stamps.length < 45) requestAnimationFrame(sample);
          else resolve();
        }
        requestAnimationFrame(sample);
      });
      const intervals = stamps.slice(1).map((t, i) => t - stamps[i]);
      const scene = document.querySelector(".scene-canvas");
      return {
        meanFrameIntervalMs:
          intervals.reduce((a, b) => a + b, 0) / intervals.length,
        rendererSubmissionMs: Number(scene.dataset.renderMs),
        triangles: Number(scene.dataset.triangles),
        viewport: [innerWidth, innerHeight],
        devicePixelRatio,
      };
    });
    console.log("Measured WebGL sample:", JSON.stringify(performanceSample));
    fs.writeFileSync(
      "artifacts/spatial-performance.json",
      JSON.stringify(performanceSample, null, 2),
    );
    await page.mouse.move(750, 350);
    await page.mouse.move(850, 400, { steps: 8 });
    assert.equal(
      await page
        .locator(".cursor-particles")
        .evaluate((el) => getComputedStyle(el).pointerEvents),
      "none",
    );
    await page.locator(".arrival-copy h1").click();
    await page.screenshot({
      path: "artifacts/spatial-desktop.png",
      animations: "disabled",
    });
    const sculpture = page.locator(".scene-canvas");
    const bounds = await sculpture.boundingBox();
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width / 2 + 75,
      bounds.y + bounds.height / 2 + 30,
      { steps: 10 },
    );
    await page.mouse.up();
    await page
      .getByRole("button", { name: "Pause sculpture", exact: true })
      .click();
    await expect(page.locator(".scene-canvas canvas")).toHaveCount(1);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    const pausedFrames = await sculpture.getAttribute("data-render-frames");
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          let count = 0;
          function step() {
            if (++count < 10) requestAnimationFrame(step);
            else resolve();
          }
          requestAnimationFrame(step);
        }),
    );
    assert.equal(
      await sculpture.getAttribute("data-render-frames"),
      pausedFrames,
      "Paused scene does not continuously render",
    );
    await page
      .getByRole("button", { name: "Resume sculpture", exact: true })
      .click();
    await page.getByRole("button", { name: "Calendar", exact: true }).click();
    await expect(page.locator(".scene-canvas canvas")).toHaveCount(0);
    await page.waitForFunction(() => {
      const top = document
        .getElementById("workspace-calendar")
        .getBoundingClientRect().top;
      return top > 100 && top < 170;
    });
    await page.locator(".calendar-stage").screenshot({
      path: "artifacts/spatial-calendar-desktop.png",
      animations: "disabled",
      style: ".topbar,.professor-dock{visibility:hidden!important}",
    });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByLabel("Animation intensity").selectOption("minimal");
    await expect(clock.locator(".timepiece-second")).toBeHidden();
    await expect(clock.locator(".timepiece-minute")).toHaveCSS("animation-name", "none");
    await expect(page.locator("html")).toHaveAttribute(
      "data-motion",
      "minimal",
    );
    await page.getByRole("button", { name: /Ask the Professor/ }).click();
    await page.route("**/api/approvals", (route) =>
      route.fulfill({
        json: [
          {
            id: "visual-test",
            title: "Synthetic protected action",
            description: "Browser-only approval fixture",
            proposedChange: "{}",
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 900000).toISOString(),
          },
        ],
      }),
    );
    await page.getByRole("button", { name: /Approvals \(/ }).click();
    await expect(
      page.getByRole("heading", { name: "Synthetic protected action" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Verify and execute", exact: true }),
    ).toBeDisabled();
    await page
      .getByLabel("Golden Key", { exact: true })
      .fill("synthetic-test-key");
    await expect(
      page.getByRole("button", { name: "Verify and execute", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
    await context.setOffline(true);
    await expect(page.locator(".scene-status")).toContainText("offline");
    await context.setOffline(false);
    await page.unroute("**/api/approvals");
    const economyContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
      timezoneId: "Asia/Dubai",
    });
    await economyContext.addCookies(await context.cookies());
    await economyContext.addInitScript(() =>
      Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 2 }),
    );
    const economyPage = await economyContext.newPage();
    economyPage.setDefaultTimeout(10000);
    await economyPage.goto(base);
    await expect(economyPage.locator('html')).toHaveAttribute('data-motion','full');
    await economyPage.getByRole('button',{name:'Settings',exact:true}).click();
    await economyPage.getByLabel('Animation intensity').selectOption('full');
    await economyPage.getByRole('button',{name:'Command Center',exact:true}).click();
    await expect(economyPage.locator(".scene-canvas")).toHaveAttribute(
      "data-quality",
      "economy",
    );
    await expect(economyPage.locator(".scene-canvas canvas")).toHaveCount(1);
    await economyPage
      .getByRole("button", { name: "Goals", exact: true })
      .click();
    await expect(
      economyPage.getByRole("button", { name: "+ Create goal", exact: true }),
    ).toBeVisible();
    console.log(
      "PASS: constrained 2-core device uses lightweight 3D and navigation remains responsive",
    );
    await economyContext.close();
    const fallbackContext = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
      timezoneId: "Asia/Dubai",
      reducedMotion: "reduce",
    });
    await fallbackContext.addCookies(await context.cookies());
    await fallbackContext.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        if (
          kind === "webgl2" ||
          kind === "webgl" ||
          kind === "experimental-webgl"
        )
          return null;
        return original.call(this, kind, ...args);
      };
    });
    const fallbackPage = await fallbackContext.newPage();
    await fallbackPage.goto(base);
    await expect(fallbackPage.locator(".professor-launcher")).toHaveCSS(
      "opacity",
      "0.85",
    );
    await expect(fallbackPage.locator(".scene-fallback-note")).toBeVisible();
    await fallbackPage.screenshot({ path: "artifacts/spatial-fallback.png" });
    await fallbackPage
      .getByRole("button", { name: "Goals", exact: true })
      .click();
    await expect(
      fallbackPage.getByRole("button", { name: "+ Create goal", exact: true }),
    ).toBeVisible();
    assert.ok(
      await fallbackPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Fallback mobile has no horizontal overflow",
    );
    await fallbackContext.close();
    assert.deepEqual(errors, [], "No browser runtime errors");
    console.log(
      "PASS: production browser workflows and spatial acceptance (record editing/completion, persisted chat/evidence/reports, quick capture, calendar modes/links, UTC-server/Dubai-client hydration, deep links/back/forward, motion persistence, 3D keyboard/drag/pause/offscreen disposal, WebGL fallback, approvals, offline, desktop/mobile layout).",
    );
  } finally {
    if (browser) await browser.close();
    child.kill();
    database.closeAllConnections();
    await new Promise((resolve) => database.close(resolve));
    await limits.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
