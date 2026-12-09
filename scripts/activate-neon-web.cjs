const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const parse=file=>Object.fromEntries(fs.readFileSync(file,'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,'$2')];}));
const runtime=parse('.env.neon.production.local'),ready=JSON.parse(fs.readFileSync('artifacts/neon-cutover-ready.json','utf8'));
if(runtime.NEON_PROJECT_ID!=='summer-night-07590199'||!ready.ready)throw Error('Verified cutover required');
const file=fs.readdirSync('artifacts/backups').find(f=>f.startsWith('production-account-lookup-'));
const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'unprotect',path.resolve('artifacts/backups',file)],{encoding:null});if(result.status!==0)throw Error('Existing lookup configuration unavailable');
const lookup=JSON.parse(result.stdout.toString());if(lookup.name!=='HEISENBERG_LOOKUP_SECRET'||!lookup.value)throw Error('Invalid lookup configuration');
const values={HEISENBERG_DATABASE_BACKEND:'neon',DATABASE_URL:runtime.DATABASE_URL,HEISENBERG_RATE_LIMIT_BACKEND:'postgres',HEISENBERG_LOOKUP_SECRET:lookup.value};
const cli='C:/Users/syeds/AppData/Local/npm-cache/_npx/69f9afb961c37556/node_modules/vercel/dist/vc.js';
for(const[name,value]of Object.entries(values)){
 const saved=spawnSync(process.execPath,[cli,'env','add',name,'--environment','production','--project','hiesenberg','--scope','murtajizali5477-2328','--type',name==='DATABASE_URL'||name.endsWith('SECRET')?'secret':'config','--force','--yes'],{input:value,encoding:'utf8',timeout:45000});
 if(saved.status!==0)throw Error('Could not save '+name+'; provider output suppressed');console.log('Saved production setting '+name+'.');
}
console.log('Production web database configuration saved. Deploy the tested source to activate.');
