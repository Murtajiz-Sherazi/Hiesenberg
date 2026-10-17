const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

async function main() {
  const port = '3217';
  const base = `http://127.0.0.1:${port}`;
  // Explicitly override .env.local: smoke tests must not access real services.
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', port], {
    env: { ...process.env, NODE_ENV: 'production', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', GEMINI_API_KEY: '',
      UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', HEISENBERG_SESSION_SECRET: 'test-only-secret-at-least-32-characters',
      HEISENBERG_KEY_SALT: '', HEISENBERG_KEY_HASH: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.resume();
  child.stderr.resume();
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw Error('Production server exited');
      try { if ((await fetch(base + '/login')).status === 200) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'Production server ready');
    const paths = fs.readdirSync('src/app/api', { recursive: true })
      .filter(path => /[\\/]route\.ts$/.test(path))
      .map(path => '/api/' + path.replaceAll('\\', '/').replace(/\/route\.ts$/, '').replace(/\[[^\]]+\]/g, 'test-id'))
      .filter(path => path !== '/api/auth/login');
    let checks = 0;
    for (const path of paths) {
      for (const method of ['GET', 'POST']) {
        for (const cookie of ['', 'heisenberg_session=owner.9999999999.forged']) {
          const response = await fetch(base + path, { method, headers: { cookie }, redirect: 'manual' });
          assert.equal(response.status, 401, `${method} ${path}`);
          assert.equal((await response.json()).error, 'Unauthorized');
          checks++;
        }
      }
    }
    assert.equal((await fetch(base, { redirect: 'manual' })).status, 307);
    assert.equal((await fetch(base + '/api/auth/login', { method: 'POST', body: '{}' })).status, 503);
    console.log(`PASS: ${checks} private API HTTP checks; home redirects; unconfigured Redis fails closed.`);
  } finally {
    child.kill();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
