const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createLoader}=require('./test-loader.cjs');
test('Telegram webhook requires its secret, accepts only the setup private chat and hashes one-time linking codes',async()=>{
 const calls=[],pending=[];
 const worker=createLoader({overrides:{'../src/lib/accounts/database':{accountRPC:async(name,body)=>{calls.push({name,body});return name==='hb_telegram_receive'?{accepted:true}:null;}}}})('cloudflare/worker.ts').default;
 const env={TELEGRAM_WEBHOOK_SECRET:'a'.repeat(64),HEISENBERG_WORKER_SECRET:'b'.repeat(64),TELEGRAM_SETUP_USER_ID:'123',TELEGRAM_SETUP_CHAT_ID:'123'};
 const ctx={waitUntil:p=>pending.push(p)};
 const update={update_id:1,message:{from:{id:123,is_bot:false},chat:{id:123,type:'private'},text:'/start HB_'+'c'.repeat(48)}};
 const request=(value,secret=env.TELEGRAM_WEBHOOK_SECRET)=>new Request('https://staging.test/telegram',{method:'POST',headers:{'Content-Type':'application/json','x-telegram-bot-api-secret-token':secret},body:JSON.stringify(value)});
 assert.equal((await worker.fetch(request(update,'wrong'),env,ctx)).status,401);
 assert.equal(calls.length,0);
 const other=structuredClone(update);other.message.from.id=999;other.message.chat.id=999;
 assert.equal((await worker.fetch(request(other),env,ctx)).status,200);assert.equal(calls.length,0);
 assert.equal((await worker.fetch(request(update),env,ctx)).status,200);
 await Promise.all(pending);
 const receive=calls.find(c=>c.name==='hb_telegram_receive');
 assert.equal(receive.body.p_link_digest,createHash('sha256').update('HB_'+'c'.repeat(48)).digest('hex'));
 assert.equal(calls.filter(c=>c.name==='hb_telegram_receive').length,1);
 assert.equal((await worker.fetch(new Request('https://staging.test/inference',{method:'POST'}),env,ctx)).status,401);
});
test('Telegram outage returns a retryable response, without acknowledging unsaved inbound messages',async()=>{
 const worker=createLoader({overrides:{'../src/lib/accounts/database':{accountRPC:async()=>{throw Error('private failure');}}}})('cloudflare/worker.ts').default;
 const env={TELEGRAM_WEBHOOK_SECRET:'a'.repeat(64),TELEGRAM_SETUP_USER_ID:'123',TELEGRAM_SETUP_CHAT_ID:'123'};
 const request=new Request('https://staging.test/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({update_id:3,message:{from:{id:123,is_bot:false},chat:{id:123,type:'private'},text:'Hello'}})});
 const result=await worker.fetch(request,env,{waitUntil:()=>assert.fail('Unsaved work must not run')});
 assert.equal(result.status,503);assert.doesNotMatch(await result.text(),/private failure/);
});
