const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash,createHmac}=require('node:crypto');
const {createLoader}=require('./test-loader.cjs');
const {databaseFixture}=require('./test-fixtures.cjs');

test('text attachments are explicit, bounded and never silently truncated',()=>{
 const {appendTextAttachment}=createLoader()('src/lib/textAttachment.ts');
 assert.match(appendTextAttachment('Read this','notes.md','Synthetic notes',15),/Synthetic notes/);
 assert.throws(()=>appendTextAttachment('','image.png','data',4),/not supported/);
 assert.throws(()=>appendTextAttachment('','notes.txt','x',65537),/64 KB/);
 assert.throws(()=>appendTextAttachment('x'.repeat(7990),'notes.txt','extra',5),/nothing has been truncated/);
 assert.throws(()=>appendTextAttachment('','notes.txt','\u0000',1),/readable/);
});

test('sessions bind browser/trusted IP, reject legacy tokens, renew idle expiry and enforce absolute expiry',()=>{
 const secret='synthetic-security-secret-longer-than-32';
 const load=createLoader({env:{HEISENBERG_SESSION_SECRET:secret,VERCEL:'1'}});
 const auth=load('src/lib/session.ts');
 const client=(ua='test-agent',ip='192.0.2.1')=>({headers:new Headers({'user-agent':ua,'x-forwarded-for':ip})});
 const token=auth.createSession(client());
 assert.ok(auth.validSession(token,client()));
 assert.equal(auth.validSession(token,client('other-agent')),false);
 assert.equal(auth.validSession(token,client('test-agent','192.0.2.2')),false);
 assert.equal(auth.validSession('owner.9999999999.'+'a'.repeat(64),client()),false);
 assert.equal(auth.renewSession(token,client()),undefined);
 const now=Math.floor(Date.now()/1000),fingerprint=createHash('sha256').update('test-agent\n192.0.2.1').digest('hex');
 const signed=(expires,issued)=>{const p=`owner.${expires}.${issued}.${fingerprint}.${'a'.repeat(32)}`;return p+'.'+createHmac('sha256',secret).update(p).digest('hex');};
 const nearing=signed(now+100,now-600),renewed=auth.renewSession(nearing,client());
 assert.ok(auth.validSession(renewed,client()));
 assert.equal(renewed.split('.')[2],nearing.split('.')[2]);
 const absolute=signed(now+20,now-auth.SESSION_MAX_SECONDS+40);
 assert.ok(Number(auth.renewSession(absolute,client()).split('.')[1])<=now+40);
 assert.equal(auth.validSession(signed(now-1,now-500),client()),false);
 assert.equal(auth.validSession(signed(now+800,now-auth.SESSION_MAX_SECONDS-1),client()),false);
 assert.equal(auth.validSession(signed(now+800,now+1000),client()),false);
});

test('in-flight GET coordination never caches settled data or replays mutations',async()=>{
 let calls=0,release;
 const load=createLoader({fetch:()=>{calls++;return new Promise(resolve=>release=()=>resolve({ok:true,status:200,json:async()=>({revision:calls})}));}});
 const {fetchJSON}=load('src/lib/clientApi.ts');
 const a=fetchJSON('/api/test'),b=fetchJSON('/api/test');
 assert.equal(calls,1);release();await Promise.all([a,b]);
 const c=fetchJSON('/api/test');assert.equal(calls,2);release();await c;
 const d=fetchJSON('/api/test',{method:'POST'});assert.equal(calls,3);release();await d;
 const e=fetchJSON('/api/test',{method:'POST'});assert.equal(calls,4);release();await e;
});

test('client errors handle expired sessions, non-JSON failures and network ambiguity safely',async()=>{
 for(const response of [
  {ok:false,status:401,json:async()=>({})},
  {ok:false,status:502,json:async()=>{throw Error('html')}},
 ]){
  const {fetchJSON}=createLoader({fetch:async()=>response})('src/lib/clientApi.ts');
  await assert.rejects(fetchJSON('/api/test'),e=>e.status===response.status&&!e.message.includes('html'));
 }
 const {fetchJSON}=createLoader({fetch:async()=>{throw Error('private-network-details')}})('src/lib/clientApi.ts');
 await assert.rejects(fetchJSON('/api/test'),e=>e.message.includes('Check the saved state')&&!e.message.includes('private-network'));
});

test('fresh-key verification has a separate distributed bucket from login',async()=>{
 const commands=[];
 const limits=createLoader({env:{UPSTASH_REDIS_REST_URL:'https://redis.test',UPSTASH_REDIS_REST_TOKEN:'synthetic'},fetch:async(_url,options)=>{commands.push(JSON.parse(options.body));return{ok:true,json:async()=>({result:0})};}})('src/lib/loginRateLimit.ts');
 const request={headers:new Headers()};
 await limits.loginRetryAfter(request);await limits.verificationRetryAfter(request);
 assert.match(commands[0][3],/heisenberg:login:global/);assert.match(commands[1][3],/heisenberg:verification:global/);
 assert.equal(commands[0].at(-1),'5');assert.equal(commands[1].at(-1),'30');
});

test('completed research history does not exhaust active queue capacity',async()=>{
 const {load,state}=databaseFixture();
 state().data.settings=[{id:'jobs',key:'heisenberg.autonomy.jobs',value:JSON.stringify(Array.from({length:250},(_,i)=>({id:String(i),status:'completed',attempts:1,researchId:String(i)}))),updatedAt:''}];
 const queue=load('src/ai/autonomyJobs.ts');
 await queue.enqueueResearchJob({researchId:'new',title:'Synthetic',objective:'Public test'});
 const jobs=await queue.listAutonomousJobs();
 assert.equal(jobs.length,251);assert.equal(jobs.filter(j=>j.status==='completed').length,250);
});
