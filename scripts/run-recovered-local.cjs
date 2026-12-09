// Emergency single-laptop runtime. Binds loopback only; never reconfigures production.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {spawn,spawnSync}=require('node:child_process');
const {randomBytes,randomUUID,createHash,timingSafeEqual}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const root='E:/hiesenberg data saved';
const parse=file=>Object.fromEntries(fs.readFileSync(file,'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,'$2')];}));
async function main(){
 const status=JSON.parse(fs.readFileSync(path.join(root,'RECOVERY STATUS.json'),'utf8'));
 if(status.workspaceContentsVerified!==true || !path.resolve(status.databaseDirectory).toLowerCase().startsWith(path.resolve(root).toLowerCase()+path.sep))throw Error('Verified local recovery required.');
 const live=parse('.env.local'),bot=parse('.env.omnipresence.production');
 const lookupFile=fs.readdirSync('artifacts/backups').find(f=>f.startsWith('production-account-lookup-'));
 const decrypted=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'unprotect',path.resolve('artifacts/backups',lookupFile)],{encoding:null});
 if(decrypted.status!==0)throw Error('Original account lookup configuration unavailable.');
 const lookup=JSON.parse(decrypted.stdout.toString());
 if(lookup.name!=='HEISENBERG_LOOKUP_SECRET'||typeof lookup.value!=='string'||lookup.value.length<32)throw Error('Invalid lookup configuration.');
 const db=new PGlite(status.databaseDirectory);await db.waitReady;
 // Restore identity sequences as well as rows, so future writes cannot collide.
 const sequences=(await db.query("select table_name,column_name,pg_get_serial_sequence(format('%I.%I',table_schema,table_name),column_name) as seq from information_schema.columns where table_schema='public' and (is_identity='YES' or column_default like 'nextval%')")).rows;
 for(const row of sequences){if(!/^[a-z_]+$/.test(row.table_name)||!/^[a-z_]+$/.test(row.column_name))throw Error('Invalid sequence identifier');await db.query('select setval($1::regclass,greatest(coalesce(max("'+row.column_name+'"),0),1),coalesce(max("'+row.column_name+'"),0)>0) from public."'+row.table_name+'"',[row.seq]);}
 const functions=new Set((await db.query("select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb\\_%' escape '\\'")).rows.map(r=>r.proname));
 const serviceKey=randomBytes(48).toString('hex');
 const equal=value=>typeof value==='string'&&value.length===serviceKey.length&&timingSafeEqual(Buffer.from(value),Buffer.from(serviceKey));
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'&&req.url==='/health'){res.end('{"ready":true}');return;}
  if(req.method!=='POST'||req.headers.origin||!equal(req.headers.apikey)||req.headers.authorization!=='Bearer '+serviceKey){res.writeHead(401).end('{"error":"Unauthorized"}');return;}
  const name=/^\/rest\/v1\/rpc\/(hb_[a-z_]+)$/.exec(req.url||'')?.[1];
  if(!name||!functions.has(name)){res.writeHead(404).end('{}');return;}
  try{
   let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>32*1024*1024)throw Error('Request too large');chunks.push(chunk);}
   const args=JSON.parse(Buffer.concat(chunks).toString()),entries=Object.entries(args);
   if(!args||Array.isArray(args)||entries.some(([key])=>!/^[a-z_]+$/.test(key)))throw Error('Invalid RPC arguments');
   const result=await db.query('select public."'+name+'"('+entries.map(([key],i)=>'"'+key+'" => $'+(i+1)).join(',')+') as result',entries.map(([,value])=>value));
   res.end(JSON.stringify(result.rows[0]?.result??null));
  }catch(error){const code=/^[A-Z0-9]{5}$/.test(error.code||'')?error.code:'local_error';res.writeHead(code==='23505'?409:400).end(JSON.stringify({code}));}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3351,'127.0.0.1',resolve);});
 const env={...process.env,...live,NODE_ENV:'production',VERCEL:'0',SUPABASE_URL:'http://127.0.0.1:3351',SUPABASE_SERVICE_ROLE_KEY:serviceKey,HEISENBERG_LOOKUP_SECRET:lookup.value,HEISENBERG_RATE_LIMIT_BACKEND:'postgres',HEISENBERG_AI_PROVIDER:'workers_ai',HEISENBERG_AI_GATEWAY_URL:'https://heisenberg-omnipresence.murtajizali5477.workers.dev',HEISENBERG_WORKER_SECRET:bot.HEISENBERG_WORKER_SECRET,HEISENBERG_FREE_ONLY:'true',HEISENBERG_WORKERS_AI_FREE_VERIFIED:'true',HEISENBERG_TELEGRAM_READY:'false',HEISENBERG_ACCOUNTABILITY_READY:'false',HEISENBERG_AUTONOMY_ENABLED:'false'};
 const log=fs.openSync('artifacts/recovered-next.log','a');
 const app=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','--hostname','127.0.0.1','--port','3350'],{env,stdio:['ignore',log,log],windowsHide:true});
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:3350/login')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
 if(!ready){app.kill();throw Error('Recovered app did not start.');}
 const id=randomUUID(),token=randomBytes(32).toString('hex'),ua='Heisenberg recovery acceptance';
 const digest=createHash('sha256').update(JSON.stringify([token,ua,'local'])).digest('hex');
 try{
  const login=await db.query('select public.hb_login(null,true,null,$1,$2) as result',[id,digest]);
  if(!login.rows[0].result)throw Error('Recovered account cannot sign in.');
  const r=await fetch('http://127.0.0.1:3350/api/dashboard',{headers:{Cookie:'heisenberg_session=v2.'+id+'.'+token,'User-Agent':ua}});
  if(!r.ok)throw Error('Recovered dashboard verification failed.');
  const dashboard=await r.json();
  if(!Array.isArray(dashboard.goals))throw Error('Invalid recovered dashboard.');
  const expected=(await db.query("select data from public.heisenberg_state where account_id='owner'")).rows[0].data;
  if(dashboard.goals.length!==(expected.goals?.length||0))throw Error('Recovered goal count differs.');
  console.log('REAL DASHBOARD VERIFIED: '+dashboard.goals.length+' saved owner goals; original records preserved.');
 }finally{await db.query('update public.hb_sessions set revoked_at=now() where id=$1',[id]);}
 fs.writeFileSync('artifacts/recovered-runtime-status.json',JSON.stringify({url:'http://127.0.0.1:3350',pid:process.pid,appPid:app.pid,databaseDirectory:status.databaseDirectory,backupDate:status.backupDate,ready:true},null,2));
 console.log('RECOVERED APP READY: http://127.0.0.1:3350 — sign in with your existing owner Golden Key. Laptop must remain on.');
 const stop=async()=>{app.kill();server.close();await db.close();process.exit(0);};process.on('SIGINT',stop);process.on('SIGTERM',stop);
 app.on('exit',()=>{server.close();void db.close();});
}
main().catch(()=>{console.error('Recovered app could not start; private error details suppressed. Production remains unchanged.');process.exitCode=1;});
