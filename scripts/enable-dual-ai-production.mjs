// Only new routing settings; existing Gemini key/model and all account credentials are preserved.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const config=Object.fromEntries(readFileSync(".env.ollama.bridge","utf8").split(/\r?\n/).filter(Boolean).map(l=>[l.slice(0,l.indexOf("=")),l.slice(l.indexOf("=")+1)]));
if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(config.OLLAMA_BASE_URL||"")||(config.OLLAMA_SERVICE_TOKEN||"").length<48||config.OLLAMA_MODEL!=="gemma3:4b")throw Error("Verified authenticated bridge configuration required.");
const cli="C:/Users/syeds/AppData/Local/npm-cache/_npx/69f9afb961c37556/node_modules/vercel/dist/vc.js";
for(const[name,value]of Object.entries({OLLAMA_BASE_URL:config.OLLAMA_BASE_URL,OLLAMA_SERVICE_TOKEN:config.OLLAMA_SERVICE_TOKEN,OLLAMA_MODEL:config.OLLAMA_MODEL,OLLAMA_FREE_CONFIRMED:"true",HEISENBERG_AI_PROVIDER:"hybrid"})){
 const r=spawnSync(process.execPath,[cli,"env","add",name,"--environment","production","--project","hiesenberg","--scope","murtajizali5477-2328","--type",name.endsWith("TOKEN")?"secret":"config","--force","--yes"],{input:value,encoding:"utf8",env:{...process.env,VERCEL_TELEMETRY_DISABLED:"1"},timeout:45000});
 if(r.status!==0)throw Error(`Could not save ${name}; provider output suppressed.`);
 console.log(`Saved production routing setting ${name}.`);
}
