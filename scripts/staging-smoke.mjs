import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const launcher=process.env.HEISENBERG_VERCEL_CLI;
if(!launcher) throw new Error('Set HEISENBERG_VERCEL_CLI to the installed Vercel CLI entrypoint.');
const base='https://hiesenberg-1bdc6ufu1-murtajizali5477-2328.vercel.app';
function check(path,expected,extra=[]) {
 const result=spawnSync(process.execPath,[launcher,'curl',base+path,'--scope','murtajizali5477-2328','--','--silent','--show-error','--write-out','\nHTTP:%{http_code}',...extra],{encoding:'utf8',env:{...process.env,VERCEL_TELEMETRY_DISABLED:'1'}});
 if(result.status!==0) throw new Error('Preview request failed; output suppressed.');
 const code=Number(result.stdout.match(/HTTP:(\d+)\s*$/)?.[1]);
 assert.equal(code,expected,`${path} returned ${code}, expected ${expected}`);
 console.log(`PASS ${path}: ${code}`);
}
for(const path of ['/api/account','/api/goals','/api/admin/accounts']) check(path,401);
check('/api/auth/login',401,['--request','POST','--header','Content-Type: application/json','--header',`Origin: ${base}`,'--data',JSON.stringify({key:'Synthetic-invalid-staging-probe!93'})]);
check('/api/auth/login',403,['--request','POST','--header','Content-Type: application/json','--header','Origin: https://untrusted.invalid','--data','{}']);
