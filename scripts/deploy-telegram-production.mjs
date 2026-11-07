// Explicit production promotion. Does not alter Golden Keys, existing state or web AI settings.
import { readFileSync, writeFileSync, unlinkSync, existsSync, mkdirSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
const parse = file => Object.fromEntries(readFileSync(file,"utf8").split(/\r?\n/).filter(line=>line&&!line.startsWith("#")&&line.includes("=")).map(line=>{const i=line.indexOf("=");return[line.slice(0,i),line.slice(i+1).replace(/^(["'])(.*)\1$/,"$2")];}));
const live=parse(".env.local"),test=parse(".env.omnipresence.staging");
if(live.SUPABASE_URL!=="https://xcwzyqbkpomglhdwxayn.supabase.co"||!live.SUPABASE_SERVICE_ROLE_KEY)throw Error("Verified production configuration required.");
const privateFile=".env.omnipresence.production";
if(!existsSync(privateFile))writeFileSync(privateFile,Object.entries({TELEGRAM_BOT_TOKEN:test.TELEGRAM_BOT_TOKEN,TELEGRAM_BOT_USERNAME:test.TELEGRAM_BOT_USERNAME,TELEGRAM_SETUP_USER_ID:test.TELEGRAM_SETUP_USER_ID,TELEGRAM_SETUP_CHAT_ID:test.TELEGRAM_SETUP_CHAT_ID,TELEGRAM_WEBHOOK_SECRET:randomBytes(32).toString("hex"),HEISENBERG_WORKER_SECRET:randomBytes(48).toString("hex")}).map(([k,v])=>`${k}=${v}`).join("\n")+"\n",{flag:"wx",mode:0o600});
const bot=parse(privateFile),secrets={SUPABASE_URL:live.SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:live.SUPABASE_SERVICE_ROLE_KEY};
for(const name of ["TELEGRAM_BOT_TOKEN","TELEGRAM_WEBHOOK_SECRET","TELEGRAM_SETUP_USER_ID","TELEGRAM_SETUP_CHAT_ID","HEISENBERG_WORKER_SECRET"])secrets[name]=bot[name];
if(Object.values(secrets).some(v=>!v))throw Error("Missing production secret");
mkdirSync("artifacts",{recursive:true});const file="artifacts/telegram-production-secrets.json";
writeFileSync(file,JSON.stringify(secrets),{mode:0o600});
const wrangler="C:/Users/syeds/OneDrive/Pictures/Documents/ChatGPT/ARGUS 2/node_modules/wrangler/bin/wrangler.js";
try {
const result=spawnSync(process.execPath,[wrangler,"deploy","--config","cloudflare/wrangler.production.jsonc","--tsconfig","C:/Users/syeds/Heisenberg/tsconfig.json","--secrets-file","C:/Users/syeds/Heisenberg/"+file,"--minify"],{encoding:"utf8",env:{...process.env,WRANGLER_LOG_PATH:"C:/Users/syeds/Heisenberg/artifacts/wrangler-production.log",WRANGLER_SEND_METRICS:"false"},timeout:120000});
if(result.status!==0)throw Error("Worker deployment failed; raw output suppressed.");
console.log("Production Telegram Worker deployed on the existing Free plan.");
const response=await fetch(live.SUPABASE_URL+"/rest/v1/rpc/hb_omni_configure",{method:"POST",headers:{apikey:live.SUPABASE_SERVICE_ROLE_KEY,Authorization:"Bearer "+live.SUPABASE_SERVICE_ROLE_KEY,"Content-Type":"application/json"},body:JSON.stringify({p_digest:createHash("sha256").update(bot.HEISENBERG_WORKER_SECRET).digest("hex")}),signal:AbortSignal.timeout(15000)});
if(!response.ok)throw Error("Production Worker authorization failed.");
console.log("Production Worker authorization registered. Existing goals and keys unchanged.");
const cli="C:/Users/syeds/AppData/Local/npm-cache/_npx/69f9afb961c37556/node_modules/vercel/dist/vc.js";
for(const [name,value] of Object.entries({TELEGRAM_BOT_USERNAME:bot.TELEGRAM_BOT_USERNAME,HEISENBERG_WORKER_SECRET:bot.HEISENBERG_WORKER_SECRET,HEISENBERG_AI_GATEWAY_URL:"https://heisenberg-omnipresence.murtajizali5477.workers.dev",HEISENBERG_TELEGRAM_READY:"true"})){
 const r=spawnSync(process.execPath,[cli,"env","add",name,"--environment","production","--project","hiesenberg","--scope","murtajizali5477-2328","--type",name.endsWith("SECRET")?"secret":"config","--force","--yes"],{input:value,encoding:"utf8",env:{...process.env,VERCEL_TELEMETRY_DISABLED:"1"},timeout:45000});
 if(r.status!==0)throw Error(`Could not save ${name}; provider output suppressed.`);
 console.log(`Saved production Telegram setting ${name}.`);
}
console.log("Provisioning complete. Bot webhook is not switched by this script.");
}catch(error){console.error(error instanceof Error?error.message:"Provisioning failed; no credential values displayed.");process.exitCode=1;}
finally{unlinkSync(file);}
