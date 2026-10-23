const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { createLoader } = require('./test-loader.cjs');

test('PostgreSQL limiter enforces shared windows, expiry, hashed dimensions and fails closed', async () => {
 const db = new PGlite();
 try {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  const migration = fs.readFileSync('supabase/migrations/20261020114924_postgres_rate_limit.sql','utf8');
  await db.exec(migration); await db.exec(migration);
  const rpc = async (_, p) => (await db.query('select public.hb_rate_limit($1,$2,$3) as retry',[p.p_keys,p.p_limits,p.p_window_seconds])).rows[0].retry;
  const env = { HEISENBERG_RATE_LIMIT_BACKEND:'postgres', VERCEL:'1' };
  const load = () => createLoader({env,overrides:{'@/lib/accounts/database':{accountRPC:rpc}}})('src/lib/loginRateLimit.ts');
  const request = new Request('https://synthetic.test',{headers:{'x-forwarded-for':'192.0.2.1'}});
  const results = await Promise.all(Array.from({length:12},()=>load().loginRetryAfter(request)));
  assert.equal(results.filter(n=>n===0).length,10);
  assert.ok(results.slice(10).every(n=>n>0 && n<=900));
  const rows = (await db.query('select * from hb_rate_limits')).rows;
  assert.ok(rows.every(r=>!r.bucket_key.includes('192.0.2.1')));
  const expiry = rows.find(r=>r.bucket_key.includes(':ip:')).expires_at;
  await load().loginRetryAfter(request);
  assert.equal((await db.query("select expires_at from hb_rate_limits where bucket_key like '%:ip:%'")).rows[0].expires_at.toISOString(),expiry.toISOString());
  await db.exec("update hb_rate_limits set expires_at=clock_timestamp()-interval '1 second'");
  assert.equal(await load().loginRetryAfter(request),0);
  const grants = (await db.query("select has_function_privilege('anon','public.hb_rate_limit(text[],integer[],integer)','execute') as anon,has_table_privilege('service_role','public.hb_rate_limits','select') as direct")).rows[0];
  assert.deepEqual(grants,{anon:false,direct:false});
  await assert.rejects(rpc('',{p_keys:['same','same'],p_limits:[1,1],p_window_seconds:60}));
  for(const result of [-1,'0',null,1.5]) {
   const broken=createLoader({env,overrides:{'@/lib/accounts/database':{accountRPC:async()=>result}}})('src/lib/loginRateLimit.ts');
   await assert.rejects(broken.loginRetryAfter(request));
  }
  const offline=createLoader({env,overrides:{'@/lib/accounts/database':{accountRPC:async()=>{throw Error('offline')}}}})('src/lib/loginRateLimit.ts');
  await assert.rejects(offline.loginRetryAfter(request));
 } finally { await db.close(); }
});
