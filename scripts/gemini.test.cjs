const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./test-loader.cjs');

test('API errors distinguish provider outages from storage failures without exposing raw details',async()=>{
 const load=createLoader();
 const {GeminiServiceError}=load('src/ai/geminiTransport.ts');
 const {apiError}=load('src/lib/api.ts');
 const outage=apiError(new GeminiServiceError());
 assert.equal(outage.status,503);
 assert.equal(outage.headers.get('Retry-After'),'30');
 assert.match((await outage.json()).error,/AI provider/);
 const quota=apiError(new GeminiServiceError(429,'Provider limit reached.'));
 assert.equal(quota.status,429);
 const storage=apiError(new Error('PRIVATE DATABASE DETAILS'));
 assert.equal((await storage.json()).error,'Storage or service unavailable. Your data has not been replaced.');
});

test('Gemini fallback preserves the request and reports the actual model without exceeding three calls', async () => {
 const calls=[];
 const body={contents:[{role:'user',parts:[{text:'Synthetic hello'}]}]};
 const {requestGemini}=createLoader({fetch:async(url,options)=>{
  calls.push({url,body:options.body});
  return calls.length===1?{ok:false,status:503}:{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'OK'}]}}]})};
 }})('src/ai/geminiTransport.ts');
 const result=await requestGemini('gemini-3.8-flash','synthetic-key',body);
 assert.equal(result.model,'gemini-3.5-flash');
 assert.equal(calls.length,2);
 assert.ok(calls[1].url.includes('gemini-3.5-flash:generateContent'));
 assert.equal(calls[0].body,calls[1].body);
});

test('Gemini auth failures are not retried or exposed; context bounds fail before network calls', async()=>{
 let count=0;
 const {requestGemini}=createLoader({fetch:async()=>{count++;return {ok:false,status:403,json:async()=>({error:{message:'PRIVATE PROVIDER DETAILS'}})}}})('src/ai/geminiTransport.ts');
 await assert.rejects(requestGemini('primary','synthetic',{}),e=>e.status===503&&!e.message.includes('PRIVATE'));
 assert.equal(count,1);
 await assert.rejects(requestGemini('primary','synthetic',{text:'x'.repeat(131073)}),e=>e.status===400);
 assert.equal(count,1);
});

test('Gemini quota retries keep the same model and outages have a bounded call budget',async()=>{
 for(const status of [429,503]){
  const urls=[];
  const {requestGemini}=createLoader({fetch:async url=>{urls.push(url);return {ok:false,status}}})('src/ai/geminiTransport.ts');
  await assert.rejects(requestGemini('primary','synthetic',{}),e=>e.status===status&&e.message.includes('preserved'));
  assert.equal(urls.length,3);
  if(status===429) assert.ok(urls.every(url=>url.includes('/primary:')));
 }
});

test('Gemini network failures use fallback and malformed success is a provider error',async()=>{
 let count=0;
 const module=createLoader({fetch:async()=>{if(++count===1)throw Error('network');return {ok:true,json:async()=>({candidates:[]})}}})('src/ai/geminiTransport.ts');
 assert.equal((await module.requestGemini('primary','synthetic',{})).model,'gemini-3.5-flash');
 const malformed=createLoader({fetch:async()=>({ok:true,json:async()=>{throw Error('bad body')}})})('src/ai/geminiTransport.ts');
 await assert.rejects(malformed.requestGemini('primary','synthetic',{}),e=>e.status===503);
});
