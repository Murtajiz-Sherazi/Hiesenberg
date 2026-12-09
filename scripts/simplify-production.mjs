// Explicit, repeatable rollout; never prints credential values or changes account data.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
const parse = file => Object.fromEntries(readFileSync(file,"utf8").split(/\r?\n/).filter(l=>l&&!l.startsWith("#")&&l.includes("=")).map(l=>{const i=l.indexOf("=");return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,"$2")];}));
const database=parse(".env.local"), bot=parse(".env.omnipresence.production");
if(database.SUPABASE_URL!=="https://xcwzyqbkpomglhdwxayn.supabase.co" || !database.SUPABASE_SERVICE_ROLE_KEY || !bot.HEISENBERG_WORKER_SECRET)throw Error("Verified production configuration required.");
const gateway="https://heisenberg-omnipresence.murtajizali5477.workers.dev";
const started=Date.now();
const ai=await fetch(gateway+"/inference",{method:"POST",headers:{Authorization:`Bearer ${bot.HEISENBERG_WORKER_SECRET}`,"Content-Type":"application/json"},body:JSON.stringify({system:"Reply with READY only.",input:"Connectivity check",mode:"fast"}),signal:AbortSignal.timeout(45000)});
if(!ai.ok || typeof (await ai.json()).text!=="string")throw Error("Hosted AI preflight failed; routing was not changed.");
console.log(`Hosted AI preflight passed in ${Date.now()-started}ms (synthetic gateway check, not end-to-end chat latency).`);
let databaseReady=false;
try {
  const response=await fetch(database.SUPABASE_URL+"/rest/v1/rpc/hb_rate_limit",{method:"POST",headers:{apikey:database.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${database.SUPABASE_SERVICE_ROLE_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({p_keys:["simplification-preflight:"+randomUUID()],p_limits:[1],p_window_seconds:60}),signal:AbortSignal.timeout(15000)});
  databaseReady=response.ok && await response.json()===0;
} catch { /* Keep the current rate limiter until the live database is verified. */ }
if(!databaseReady)console.log("Database preflight blocked. The rate-limiter switch remains pending.");
if(!process.argv.includes("--apply")){console.log("Preflight only. Use --apply for the authorized production configuration update.");process.exit(0);}
const values={HEISENBERG_AI_PROVIDER:"workers_ai",HEISENBERG_AI_GATEWAY_URL:gateway,HEISENBERG_FREE_ONLY:"true",HEISENBERG_WORKERS_AI_FREE_VERIFIED:"true",...(databaseReady?{HEISENBERG_RATE_LIMIT_BACKEND:"postgres"}:{})};
const cli="C:/Users/syeds/AppData/Local/npm-cache/_npx/69f9afb961c37556/node_modules/vercel/dist/vc.js";
for(const[name,value]of Object.entries(values)){
  const result=spawnSync(process.execPath,[cli,"env","add",name,"--environment","production","--project","hiesenberg","--scope","murtajizali5477-2328","--type","config","--force","--yes"],{input:value,encoding:"utf8",timeout:45000});
  if(result.status!==0)throw Error(`Could not update ${name}; provider output suppressed. Redeployment has not been started.`);
  console.log(`Saved ${name}.`);
}
console.log("Configuration saved. Deploy the verified website source to activate it.");
