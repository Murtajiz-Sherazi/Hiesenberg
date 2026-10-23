const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { stripTypeScriptTypes } = require('node:module');
const { NextRequest } = require('next/server');

// Load source with isolated environment and fetch; no real credentials/services.
function load(file, env = {}, overrides = {}, fetch = async () => { throw Error('Unexpected network'); }) {
  const source = stripTypeScriptTypes(fs.readFileSync(file, 'utf8'));
  const names = [...source.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(\w+)/g)].map(match => match[1]);
  const output = source
    .replace(/import\s+\{([^}]+)\}\s+from\s+"([^"]+)";/g, 'const {$1} = require("$2");')
    .replace(/export\s+/g, '') + '\n' + names.map(name => `exports.${name} = ${name};`).join('\n');
  const module = { exports: {} };
  vm.runInNewContext(output, {
    module, exports: module.exports,
    require: name => overrides[name] || (name === '@/lib/accounts/database' ? { accountRPC: async () => { throw Error('Unexpected database'); } } : require(name)),
    process: { env }, Buffer, URL, AbortSignal, fetch,
  }, { filename: file });
  return module.exports;
}
const env = {
  NODE_ENV: 'production', HEISENBERG_SESSION_SECRET: 'test-only-session-secret-longer-than-32',
  HEISENBERG_KEY_SALT: 'test-only-salt',
};
const goldenKey = '1234567890123456';
env.HEISENBERG_KEY_HASH = crypto.scryptSync(goldenKey, env.HEISENBERG_KEY_SALT, 64).toString('hex');
const session = load('src/lib/session.ts', env);
const { proxy } = load('src/proxy.ts', env, { '@/lib/session': session });
const request = (path, cookie) => new NextRequest(`https://example.test${path}`, {
  headers: cookie ? { cookie: `heisenberg_session=${cookie}` } : {},
});

test('every private API route rejects absent, forged and expired sessions', () => {
  const paths = fs.readdirSync('src/app/api', { recursive: true })
    .filter(path => /[\\/]route\.ts$/.test(path))
    .map(path => '/api/' + path.replaceAll('\\', '/').replace(/\/route\.ts$/, '').replace(/\[[^\]]+\]/g, 'test-id'))
    .filter(path => path !== '/api/auth/login');
  assert.ok(paths.length >= 45);
  const expiredPayload = 'owner.1';
  const expired = `${expiredPayload}.${crypto.createHmac('sha256', env.HEISENBERG_SESSION_SECRET).update(expiredPayload).digest('hex')}`;
  for (const path of paths) {
    for (const cookie of [undefined, 'owner.9999999999.bad', expired]) {
      assert.equal(proxy(request(path, cookie)).status, 401, path);
    }
    assert.equal(proxy(request(path, ('v2.11111111-1111-4111-8111-111111111111.'+'a'.repeat(64)))).headers.get('x-middleware-next'), '1');
  }
  assert.equal(proxy(request('/')).status, 307);
  assert.equal(proxy(request('/login')).headers.get('x-middleware-next'), '1');
  assert.equal(proxy(new NextRequest('https://example.test/api/auth/login', {method:'POST',headers:{origin:'https://other.test'}})).status,403);
  const broken = load('src/proxy.ts', {}, { '@/lib/session': load('src/lib/session.ts') });
  assert.equal(broken.proxy(request('/api/goals', 'owner.9999999999.legacy')).status, 401);
});

test('login handles throttling, unavailable limiter, malformed input, wrong key and secure cookies', async () => {
  const route = limiter => load('src/app/api/auth/login/route.ts', env, {
    '@/lib/session': session, '@/lib/loginRateLimit': { loginRetryAfter: limiter, distributedRetryAfter:async()=>0 },
    '@/lib/accounts/database':{accountRPC:async()=>true},
    '@/lib/accounts/sessions':{authenticateKey:async key=>key===goldenKey?{token:'synthetic-session',account:{id:'owner'}}:undefined},
    '@/lib/accounts/goldenKeys':{lookupDigest:()=> 'synthetic'},
  });
  const post = (body) => new NextRequest('https://example.test/api/auth/login', { method: 'POST', body });
  const blocked = await route(async () => 60).POST(post('{}'));
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.equal((await route(async () => { throw Error('offline'); }).POST(post('{}'))).status, 503);
  const login = route(async () => 0);
  for (const body of ['null', '{}', '{"key":42}', '{"key":"wrong"}']) {
    assert.equal((await login.POST(post(body))).status, 401);
  }
  assert.equal((await login.POST(post('{'))).status, 400);
  const success = await login.POST(post(JSON.stringify({ key: goldenKey })));
  assert.equal(success.status, 200);
  assert.match(success.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(success.headers.get('set-cookie'), /Secure/i);
  assert.match(success.headers.get('set-cookie'), /SameSite=strict/i);
});

test('distributed limiter uses atomic expiring counters and rejects unavailable/invalid responses', async () => {
  const redisEnv = { UPSTASH_REDIS_REST_URL: 'https://redis.example.test', UPSTASH_REDIS_REST_TOKEN: 'test-only' };
  let command;
  const limiter = load('src/lib/loginRateLimit.ts', redisEnv, {}, async (_, options) => {
    command = JSON.parse(options.body);
    return { ok: true, json: async () => ({ result: 45 }) };
  });
  assert.equal(await limiter.loginRetryAfter(request('/api/auth/login')), 45);
  assert.equal(command[0], 'EVAL');
  assert.match(command[1], /INCR/);
  assert.match(command[1], /EXPIRE/);
  assert.deepEqual(command.slice(-3), ['900', '1000', '10']);
  await assert.rejects(load('src/lib/loginRateLimit.ts').loginRetryAfter(request('/')));
  for (const result of [{ error: 'denied' }, { result: '0' }, { result: -1 }]) {
    await assert.rejects(load('src/lib/loginRateLimit.ts', redisEnv, {}, async () => ({ ok: true, json: async () => result })).loginRetryAfter(request('/')));
  }
});



test('all private route exports enter account context; the repository has no owner fallback',()=>{
  const routes=fs.readdirSync('src/app/api',{recursive:true}).filter(file=>/route\.ts$/.test(file));
  for(const file of routes){if(file.replaceAll('\\','/').startsWith('auth/login/'))continue;const source=fs.readFileSync('src/app/api/'+file,'utf8');
    const methods=[...source.matchAll(/export const (GET|POST|PATCH|PUT|DELETE)\s*=\s*withAccount\(/g)];
    assert.ok(methods.length,file+' must wrap every handler');
    assert.ok(!/export async function (GET|POST|PATCH|PUT|DELETE)/.test(source),file+' has an unwrapped handler');
  }
  const source=fs.readFileSync('src/infrastructure/jsonFileRepository.ts','utf8');assert.ok(!source.includes('account_id=eq.owner'));assert.ok(!source.includes('heisenberg_compare_and_swap'));assert.match(source,/requireAccountContext/);
});
