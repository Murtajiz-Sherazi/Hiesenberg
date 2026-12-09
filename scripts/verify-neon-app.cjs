// Live provider acceptance on the isolated verification branch, never production.
const fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const {randomBytes,randomUUID,createHash,createHmac,scryptSync}=require('node:crypto');
const {Client}=require('@neondatabase/serverless');
const assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');
const parse=file=>Object.fromEntries(fs.readFileSync(file,'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,'$2')];}));
async function main(){
 const adminConfig=parse('.env.neon.verify.admin.local');if(adminConfig.NEON_BRANCH_ID!=='br-delicate-night-bgje7d44')throw Error('Isolated verification branch required');
 const live=parse('.env.local'),runtime=parse('.env.neon.production.local'),bot=parse('.env.omnipresence.production');
 const original=fs.readdirSync('artifacts/backups').find(f=>f.startsWith('production-account-lookup-'));
 const recovered=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'unprotect',path.resolve('artifacts/backups',original)],{encoding:null});if(recovered.status!==0)throw Error('Original lookup configuration unavailable');
 const lookup=JSON.parse(recovered.stdout.toString()).value;
 const url=new URL(runtime.DATABASE_URL);url.hostname=new URL(adminConfig.DATABASE_URL).hostname;
 const client=new Client({connectionString:adminConfig.DATABASE_URL,connectionTimeoutMillis:15000});await client.connect();
 const rpc=async(name,args)=>{const entries=Object.entries(args);return(await client.query('select public."'+name+'"('+entries.map(([k],i)=>'"'+k+'" => $'+(i+1)).join(',')+') as result',entries.map(([,v])=>v))).rows[0].result;};
 let child;
 try{
  const ownerBefore=(await client.query("select encode(sha256(convert_to(data::text,'UTF8')),'hex') as digest from heisenberg_state where account_id='owner'")).rows[0].digest;
  const {accountRPC}=createLoader({env:{...runtime,DATABASE_URL:url.toString()}})('src/lib/accounts/database.ts');
  const workerHash=createHash('sha256').update(bot.HEISENBERG_WORKER_SECRET).digest('hex');
  await accountRPC('hb_omni_tick',{p_worker:workerHash});
  const lease=randomBytes(32).toString('hex'),claimed=await accountRPC('hb_omni_claim',{p_worker:workerHash,p_lease:lease});
  assert.ok(claimed);const cloudProof={p_session:claimed.job.id,p_digest:lease};
  const jobInfo=await accountRPC('hb_omni_job_info',cloudProof);
  assert.equal(await accountRPC('hb_omni_mirror',{...cloudProof,p_thread:jobInfo.threadId,p_messages:[],p_through:jobInfo.mirrorAfter,p_metrics:{acceptance:true}}),true);
  await accountRPC('hb_omni_finish',{...cloudProof,p_success:true});
  const proof={p_session:randomUUID(),p_digest:randomBytes(32).toString('hex')};
  await rpc('hb_login',{p_credential:null,p_legacy:true,p_expected_version:null,...proof});
  const password='Migration!'+randomBytes(16).toString('hex')+'Z9',salt=randomBytes(24).toString('hex');
  const credential={lookup_digest:createHmac('sha256',lookup).update(password).digest('hex'),password_hash:scryptSync(password,salt,64,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex'),salt,algorithm:'scrypt-n32768-r8-p1'};
  const payload={account_type:'USER',display_name:'Migration verification',notes:'Synthetic isolated-branch acceptance only',permissions:['goals.read','goals.write','calendar.read','calendar.write','research.read','professor.chat','professor.actions','memory.read','memory.write','reports.read'],usage_limits:{chat:20,research:0,estimated_tokens:50000000,storage_bytes:50000000,jobs:0},credential,seed:{}};
  const preview=await rpc('hb_admin_prepare',{...proof,p_operation:'create',p_target:null,p_payload:payload});
  await rpc('hb_admin_execute',{...proof,p_confirmation:preview.id,p_exact_target:''});
  const log=fs.openSync('artifacts/neon-verification-next.log','a');
  child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','--hostname','127.0.0.1','--port','3360'],{env:{...process.env,...live,...runtime,DATABASE_URL:url.toString(),HEISENBERG_LOOKUP_SECRET:lookup,NODE_ENV:'production',VERCEL:'0',HEISENBERG_AI_PROVIDER:'workers_ai',HEISENBERG_AI_GATEWAY_URL:'https://heisenberg-omnipresence.murtajizali5477.workers.dev',HEISENBERG_WORKER_SECRET:bot.HEISENBERG_WORKER_SECRET,HEISENBERG_FREE_ONLY:'true',HEISENBERG_WORKERS_AI_FREE_VERIFIED:'true',HEISENBERG_TELEGRAM_READY:'false'},stdio:['ignore',log,log],windowsHide:true});
  const base='http://127.0.0.1:3360';let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/login')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.equal(ready,true);
  const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:password})});assert.equal(login.status,200,'normal chosen-key authentication');
  const cookie=login.headers.get('set-cookie').split(';')[0],headers={Cookie:cookie,'Content-Type':'application/json'};
  const initial=await (await fetch(base+'/api/dashboard',{headers})).json();assert.equal(initial.goals.length,0);
  const created=await fetch(base+'/api/goals',{method:'POST',headers,body:JSON.stringify({name:'Synthetic migration goal'})});assert.equal(created.status,201);
  assert.equal((await (await fetch(base+'/api/dashboard',{headers})).json()).goals.length,1);
  assert.equal((await fetch(base+'/api/admin/accounts',{headers})).status,403);
  const conversation=await fetch(base+'/api/conversations',{method:'POST',headers,body:JSON.stringify({title:'Migration acceptance'})});assert.equal(conversation.status,201);const thread=await conversation.json();
  const started=Date.now();
  const chat=await fetch(base+'/api/ai/chat',{method:'POST',headers,body:JSON.stringify({threadId:thread.id,requestId:randomUUID(),message:'In two short sentences, explain how you can help me plan a portfolio. Do not create or propose any records.',mode:'fast'}),signal:AbortSignal.timeout(60000)});assert.equal(chat.status,200,'live free AI conversation');
  const reply=await chat.json();assert.ok(reply.thread.messages.some(m=>m.role==='assistant'&&m.content.trim()));
  const ownerAfter=(await client.query("select encode(sha256(convert_to(data::text,'UTF8')),'hex') as digest from heisenberg_state where account_id='owner'")).rows[0].digest;assert.equal(ownerAfter,ownerBefore);
  fs.writeFileSync('artifacts/neon-live-acceptance.json',JSON.stringify({branchId:adminConfig.NEON_BRANCH_ID,normalLogin:true,isolatedGoalWrite:true,adminDenied:true,transportMirror:true,liveAIReply:true,chatElapsedMs:Date.now()-started,ownerDataUnchanged:true,verifiedAt:new Date().toISOString()},null,2));
  console.log('PASS: live Neon runtime login, isolated goal write, account isolation, denied admin access and live free AI reply; owner workspace unchanged.');
 }finally{if(child)child.kill();await client.end();}
}
main().catch(error=>{console.error(JSON.stringify({error:'Isolated Neon acceptance failed; private details suppressed',code:/^[A-Z0-9]{5}$/.test(error.code||'')?error.code:'acceptance_validation',check:typeof error.operator==='string'?error.operator:undefined,actual:typeof error.actual==='number'?error.actual:undefined,expected:typeof error.expected==='number'?error.expected:undefined}));process.exitCode=1;});
