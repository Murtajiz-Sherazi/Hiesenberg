// Production HTTP + browser regression against a disposable Supabase REST mock.
// All credentials are synthetic. No production service is contacted.
const { chromium, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { createHmac } = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function main() {
  let state = { revision: 0, data: {} };
  const database = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.apikey !== 'test-only-service-key') { res.statusCode = 401; res.end('{}'); return; }
    if (req.method === 'POST' && req.url === '/rest/v1/rpc/heisenberg_compare_and_swap') {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      const matches = body.expected_revision === state.revision;
      if (matches) state = { revision: state.revision + 1, data: body.new_data };
      res.end(JSON.stringify(matches));
    } else if (req.url.startsWith('/rest/v1/heisenberg_state?')) res.end(JSON.stringify([state]));
    else { res.statusCode = 404; res.end('{}'); }
  });
  await new Promise(resolve => database.listen(0, '127.0.0.1', resolve));
  const port = '3218';
  const base = `http://127.0.0.1:${port}`;
  const secret = 'synthetic-browser-test-session-secret-longer-than-32';
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', port], {
    env: { ...process.env, NODE_ENV: 'production', VERCEL: '0', SUPABASE_URL: `http://127.0.0.1:${database.address().port}`,
      SUPABASE_SERVICE_ROLE_KEY: 'test-only-service-key', GEMINI_API_KEY: '', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '',
      HEISENBERG_SESSION_SECRET: secret, HEISENBERG_KEY_SALT: '', HEISENBERG_KEY_HASH: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.resume(); child.stderr.resume();
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error('Production test server exited');
      try { if ((await fetch(base + '/login')).status === 200) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'Production server ready');
    browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'chrome' } : {}) });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage(); page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(base); await page.waitForURL('**/login');
    const payload = `owner.${Math.floor(Date.now() / 1000) + 3600}`;
    const signature = createHmac('sha256', secret).update(payload).digest('hex');
    await context.addCookies([{ name: 'heisenberg_session', value: `${payload}.${signature}`, url: base, httpOnly: true, sameSite: 'Strict' }]);
    await page.goto(base);
    await page.getByRole('button', { name: 'Goals', exact: true }).click();
    await page.getByRole('button', { name: '+ Create goal', exact: true }).click();
    await page.locator('.modal-card').getByLabel('Name', { exact: true }).fill('Browser regression goal');
    const goalCreated = page.waitForResponse(response => response.url().endsWith('/api/goals') && response.request().method() === 'POST');
    await page.locator('.modal-card').getByRole('button', { name: 'Create', exact: true }).click();
    assert.equal((await goalCreated).status(),201,'Same-origin goal creation succeeds');
    await page.locator('.goal-card').filter({ hasText: 'Browser regression goal' }).click();
    await page.getByRole('button', { name: '+ Add milestone', exact: true }).click();
    await page.locator('.modal-card').getByLabel('Name', { exact: true }).fill('Browser milestone');
    await page.locator('.modal-card').getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('button', { name: '+ Task', exact: true }).click();
    await page.locator('.modal-card').getByLabel('Name', { exact: true }).fill('Browser completion task');
    await page.locator('.modal-card').getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('button', { name: 'Command Center', exact: true }).click();
    await expect(page.locator('.digital-clock')).toHaveText(/\d{2}:\d{2}:\d{2}/);
    const clockText = await page.locator('.digital-clock').innerText();
    await expect(page.locator('.digital-clock')).not.toHaveText(clockText);
    await page.locator('#workspace-command .pie-slice').first().press('Enter');
    await expect(page.locator('.goal-detail-top')).toBeInViewport();
    await page.locator('#workspace-goals .pie-slice').first().press('Enter');
    await expect(page.locator('.milestone')).toBeInViewport();
    await page.getByRole('button', { name: 'Command Center', exact: true }).click();
    await page.locator('.calendar-event').filter({hasText:'Task created'}).click();
    await expect(page.locator('#workspace-goals .task-item')).toBeInViewport();
    await expect(page.locator('.navigation .active')).toHaveText('Goals');
    await page.locator('#workspace-goals').getByRole('button', { name: 'Complete', exact: true }).click();
    await page.locator('.goal-detail-top .progress-ring-inner').getByText('100%', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Reopen task', exact: true }).click();
    await page.locator('.goal-detail-top .progress-ring-inner').getByText('0%', { exact: true }).waitFor();
    await page.locator('#workspace-goals').getByRole('button', { name: 'Complete', exact: true }).click();
    await page.locator('.goal-detail-top .progress-ring-inner').getByText('100%', { exact: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Goals', exact: true }).click();
    await page.locator('.goal-card').filter({ hasText: 'Browser regression goal' }).click();
    await page.locator('.goal-detail-top .progress-ring-inner').getByText('100%', { exact: true }).waitFor();
    await page.locator('#workspace-goals').getByText('Evidence & notes', { exact: true }).click();
    await page.getByLabel('Completion evidence').fill('Synthetic completion evidence');
    await page.getByRole('button', { name: 'Save evidence', exact: true }).click();
    await page.locator('#workspace-goals').getByText('Synthetic completion evidence', { exact: true }).waitFor();
    await page.getByRole('button', { name: /Ask the Professor/ }).click();
    const composer = page.getByRole('textbox', { name: 'Message Professor Heisenberg' });
    await composer.fill('First line'); await composer.press('Shift+Enter'); await composer.press('End'); await composer.type('Second line');
    assert.equal(await composer.inputValue(), 'First line\nSecond line');
    await expect(page.getByRole('button', { name: 'Send message', exact: true })).toBeEnabled();
    await composer.press('Enter');
    await page.getByRole('button', { name: 'Retry saved message' }).waitFor();
    await page.reload(); await page.getByRole('button', { name: /Ask the Professor/ }).click();
    await page.locator('.message-content').getByText('First line\nSecond line', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close chat', exact: true }).click();
    await page.getByRole('button', { name: 'Reality Check', exact: true }).click();
    await page.locator('#workspace-reality .intelligence-workspace').getByRole('heading', { name: 'Reality Check', exact: true, level: 2 }).waitFor();
    await page.getByText('1 of 1 required tasks complete', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'R&D', exact: true }).click();
    await page.getByRole('button', { name: '+ New research', exact: true }).click();
    await page.locator('.modal-card').getByLabel('Title', { exact: true }).fill('Browser research');
    await page.locator('.modal-card').getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('button', { name: 'Open report ↗', exact: true }).click();
    await page.getByRole('heading', { name: 'Current evidence digest', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Command Center', exact: true }).click();
    await page.locator('.calendar-event').filter({hasText:'Research created'}).click();
    await expect(page.locator('.research-record')).toBeInViewport();
    await page.getByRole('button', { name: 'Reports', exact: true }).click();
    await page.getByRole('button', { name: 'Save report snapshot', exact: true }).click();
    await page.getByText('1 completed tasks', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Notifications', exact: true }).click();
    await page.getByRole('heading', { name: /Daily check-in/ }).waitFor();
    await page.locator('#workspace-notifications').getByRole('button', { name: 'Refresh', exact: true }).click();
    assert.equal(await page.getByRole('heading', { name: /Daily check-in/ }).count(), 1);
    await page.getByRole('button', { name: 'Ideas', exact: true }).click();
    await page.getByLabel('Capture an idea').fill('Browser idea');
    await page.getByRole('button', { name: 'Save idea', exact: true }).click();
    await page.getByLabel('First action within 24 hours').fill('Validate the idea with evidence');
    await page.getByRole('button', { name: 'Convert to goal', exact: true }).click();
    await page.getByText('converted:', { exact: true }).waitFor();
    assert.equal(state.data.ideas[0].convertedGoalId, state.data.goals.find(goal=>goal.name==='Browser idea').id);
    const memory = await context.request.post(base + '/api/memory', { data: {title:'Browser memory', content:'Original content',scope:'global',strength:'moderate'} });
    assert.equal(memory.status(),201);
    await page.getByRole('button', { name: 'Memory', exact: true }).click();
    await page.getByText('Correct this memory', { exact: true }).click();
    await page.getByLabel('Memory content').fill('Corrected browser memory');
    const memorySaved = page.waitForResponse(response => response.url().includes('/api/memory/') && response.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    assert.equal((await memorySaved).status(),200,'Memory correction is confirmed by backend');
    await page.getByText('Corrected browser memory', { exact: true }).waitFor();
    assert.equal(state.data.memories[0].content,'Corrected browser memory');
    await page.getByRole('button', { name: 'Notifications', exact: true }).click();
    await page.getByRole('heading', { name: /Daily check-in/ }).waitFor();
    fs.mkdirSync('artifacts', { recursive: true });
    await page.getByRole('button', { name: 'Command Center', exact: true }).click();
    await expect(page.locator('#workspace-command')).toBeInViewport();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({ path: 'artifacts/browser-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Ask the Professor/ }).click();
    await composer.waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No mobile horizontal overflow');
    await page.screenshot({ path: 'artifacts/browser-mobile.png', fullPage: false });
    assert.deepEqual(errors, [], 'No browser runtime errors');
    console.log('PASS: production browser workflows (goals, tasks, 100% progress after refresh, evidence, persisted failed chat, Shift+Enter, research report, monthly report, daily check-in, mobile layout).');
  } finally { if (browser) await browser.close(); child.kill(); await new Promise(resolve => database.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
