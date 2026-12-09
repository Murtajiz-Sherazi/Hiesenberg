// Code-only release to the existing Worker. Reuses credentials; no DB reconfiguration.
import {readFileSync,writeFileSync,unlinkSync,mkdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
const parse=file=>Object.fromEntries(readFileSync(file,"utf8").split(/\r?\n/).filter(l=>l&&!l.startsWith("#")&&l.includes("=")).map(l=>{const i=l.indexOf("=");return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,"$2")];}));
const live=parse(".env.local"),bot=parse(".env.omnipresence.production");
const neonMode=process.argv.includes("--neon");
if(!neonMode && live.SUPABASE_URL!=="https://xcwzyqbkpomglhdwxayn.supabase.co")throw Error("Unexpected production database.");
let secrets;
if(neonMode){
 const runtime=parse(".env.neon.production.local");
 const acceptance=JSON.parse(readFileSync("artifacts/neon-live-acceptance.json","utf8"));
 if(runtime.NEON_PROJECT_ID!=="summer-night-07590199"||!acceptance.liveAIReply||!acceptance.ownerDataUnchanged)throw Error("Verified Neon acceptance required.");
 secrets={DATABASE_URL:runtime.DATABASE_URL};
}else secrets={SUPABASE_URL:live.SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:live.SUPABASE_SERVICE_ROLE_KEY};
for(const name of ["TELEGRAM_BOT_TOKEN","TELEGRAM_WEBHOOK_SECRET","TELEGRAM_SETUP_USER_ID","TELEGRAM_SETUP_CHAT_ID","HEISENBERG_WORKER_SECRET"])secrets[name]=bot[name];
if(Object.values(secrets).some(v=>!v))throw Error("Existing production credentials required.");
mkdirSync("artifacts",{recursive:true});
const file="artifacts/worker-code-release-secrets.json";
try{
 writeFileSync(file,JSON.stringify(secrets),{mode:0o600,flag:"wx"});
 const result=spawnSync(process.execPath,["C:/Users/syeds/OneDrive/Pictures/Documents/ChatGPT/ARGUS 2/node_modules/wrangler/bin/wrangler.js","deploy","--config","cloudflare/wrangler.production.jsonc","--tsconfig","C:/Users/syeds/Heisenberg/tsconfig.json","--secrets-file","C:/Users/syeds/Heisenberg/"+file,"--var","HEISENBERG_DATABASE_BACKEND:"+(neonMode?"neon":"supabase"),"--var","HEISENBERG_RATE_LIMIT_BACKEND:postgres","--minify"],{encoding:"utf8",timeout:120000,env:{...process.env,WRANGLER_LOG_PATH:"C:/Users/syeds/Heisenberg/artifacts/worker-code-release.log",WRANGLER_SEND_METRICS:"false"}});
 if(result.status!==0)throw Error("Worker code release failed; provider output suppressed to protect credentials.");
 console.log(neonMode?"Existing production Worker deployed against verified Neon runtime. Bot credentials unchanged.":"Existing production Worker code deployed. Credentials and database authorization unchanged.");
}finally{try{unlinkSync(file);}catch{}}
