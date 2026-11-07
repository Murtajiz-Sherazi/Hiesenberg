const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');
const {databaseFixture}=require('./test-fixtures.cjs');
const settings={HEISENBERG_AI_PROVIDER:'hybrid',GEMINI_API_KEY:'synthetic-key',GEMINI_MODEL:'gemini-3.5-flash',OLLAMA_BASE_URL:'https://ollama.test',OLLAMA_SERVICE_TOKEN:'s'.repeat(48),OLLAMA_MODEL:'gemma3:4b',NODE_ENV:'production'};
test('hybrid sends balanced and deep requests directly to Gemini',async()=>{
 for(const mode of ['balanced','deep']){const calls=[];const {runInference}=createLoader({env:settings,fetch:async url=>{calls.push(String(url));return{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Gemini answer'}]}}]})};}})('src/ai/inference.ts');assert.equal((await runInference({system:'Synthetic',input:'Test',mode})).provider,'gemini');assert.equal(calls.length,1);assert.match(calls[0],/googleapis/);}
});
test('hybrid uses a complete Ollama result without calling Gemini',async()=>{
 let calls=0;const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"message":{"content":"Local answer"},"done":true}\n'));c.close();}});
 const {runInference}=createLoader({env:settings,fetch:async url=>{calls++;return String(url).endsWith('/api/tags')?{ok:true}:{ok:true,body:stream};}})('src/ai/inference.ts');const result=await runInference({system:'Synthetic',input:'Test',mode:'fast',task:'routine'});assert.equal(result.provider,'ollama');assert.equal(result.text,'Local answer');assert.equal(calls,2);
});
test('unavailable or interrupted Ollama falls back once before any action execution',async()=>{
 for(const interrupted of [false,true]){const calls=[];const {runInference}=createLoader({env:settings,fetch:async url=>{calls.push(String(url));if(String(url).endsWith('/api/tags')){if(!interrupted)throw Error('offline');return{ok:true};}if(String(url).endsWith('/api/chat'))return{ok:true,body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"message":{"content":"Partial"}}\n'));c.close();}})};return{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Fallback answer'}]}}]})};}})('src/ai/inference.ts');const result=await runInference({system:'Synthetic',input:'Test',mode:'fast',task:'routine'});assert.equal(result.provider,'gemini');assert.equal(result.text,'Fallback answer');assert.equal(calls.filter(u=>u.includes('googleapis')).length,1);}
});
test('free-only routing never starts an unverified Gemini fallback',async()=>{
 let calls=0;const {runInference}=createLoader({env:{...settings,HEISENBERG_FREE_ONLY:'true'},fetch:async()=>{calls++;throw Error('offline');}})('src/ai/inference.ts');await assert.rejects(runInference({system:'Synthetic',input:'Test',task:'routine'}),/free entitlement/);assert.equal(calls,1);
});
test('fast mutation/general requests stay on Gemini and never probe Ollama',async()=>{
 const calls=[];const {runInference}=createLoader({env:settings,fetch:async url=>{calls.push(String(url));return{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Answer'}]}}]})};}})('src/ai/inference.ts');
 assert.equal((await runInference({system:'Synthetic',input:'Create a goal',mode:'fast',task:'general'})).provider,'gemini');assert.equal(calls.length,1);assert.match(calls[0],/googleapis/);
});
test('read-only Professor turns cannot execute an unexpected model action envelope',async()=>{
 const fixture=databaseFixture();fixture.load('src/ai/inference.ts').runInference=async()=>({text:'<heisenberg_actions>{"actions":[{"action":"create_goal","args":{"name":"Must not exist"}}]}</heisenberg_actions>',model:'synthetic',provider:'ollama',elapsedMs:0});
 await assert.rejects(fixture.load('src/ai/openaiClient.ts').chatWithProfessorHeisenberg({message:'Hello Professor',mode:'fast'}),/No changes were executed/);
 assert.equal(fixture.state().data.goals?.length||0,0);
});
