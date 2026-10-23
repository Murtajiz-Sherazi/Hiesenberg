// Upload only the named feature branch. Never prints environment values.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const branch='codex/multi-account-golden-keys';
const names=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','HEISENBERG_RATE_LIMIT_BACKEND','HEISENBERG_LOOKUP_SECRET','HEISENBERG_KEY_SALT','HEISENBERG_KEY_HASH'];
const values=new Map();
for(const line of readFileSync('.env.staging','utf8').split(/\r?\n/)) {
 if(!line.trim()) continue;
 const split=line.indexOf('=');
 const name=line.slice(0,split),value=line.slice(split+1);
 if(split<1||!names.includes(name)||!value||values.has(name)) throw new Error('Unexpected or duplicate staging entry.');
 values.set(name,value);
}
if(values.size!==names.length||values.get('SUPABASE_URL')!=='https://poufgjucbzovjtonqtxm.supabase.co'||values.get('HEISENBERG_RATE_LIMIT_BACKEND')!=='postgres') throw new Error('Staging configuration does not match the isolated project.');
// Invoke the verified CLI entrypoint directly; values travel only through stdin.
const launcher=process.env.HEISENBERG_VERCEL_CLI;
if(!launcher) throw new Error('Set HEISENBERG_VERCEL_CLI to the verified Vercel CLI entrypoint.');
for(const name of names) {
 const result=spawnSync(process.execPath,[launcher,'env','add',name,'--environment','preview','--git-branch',branch,'--project','hiesenberg','--scope','murtajizali5477-2328','--type',name==='HEISENBERG_RATE_LIMIT_BACKEND'?'config':'secret','--force','--yes'],{input:values.get(name),encoding:'utf8',env:{...process.env,VERCEL_TELEMETRY_DISABLED:'1'}});
 if(result.status!==0) throw new Error(`Upload failed for ${name}; provider output suppressed to protect credentials.`);
 console.log(`Saved ${name} for Preview branch ${branch}.`);
}
