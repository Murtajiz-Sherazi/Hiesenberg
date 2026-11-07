const {test}=require('node:test');const assert=require('node:assert/strict');
const {databaseFixture}=require('./test-fixtures.cjs');
const {createLoader}=require('./test-loader.cjs');
const sample={scope:'global',title:'Fictional availability',content:'The fictional day off is Monday.',strength:'moderate',confidence:0.7};
test('conversation provenance is server-bound, explicit corrections preserve history and prompts exclude old values',async()=>{
 const f=databaseFixture();const {withMemoryOrigin}=f.load('src/lib/accounts/memoryOrigin.ts');
 const original=await withMemoryOrigin({kind:'conversation',threadId:'thread-a',messageId:'message-a'},()=>f.service.createMemory(sample));
 assert.equal(original.knowledge.sources[0].messageId,'message-a');assert.equal(original.knowledge.certainty,'user_stated');
 const updated=await withMemoryOrigin({kind:'manual'},()=>f.service.updateMemory(original.id,{content:'The fictional day off is Friday.'}));
 assert.equal(updated.knowledge.revision,2);assert.equal(updated.knowledge.history[0].content,sample.content);assert.equal(updated.confidence,0.7);
 const context=await f.load('src/ai/contextBuilder.ts').buildHeisenbergContext({query:'day off'});
 assert.equal(context.globalMemory[0].content,updated.content);assert.equal(context.globalMemory[0].knowledge.history.length,0);
 let prompt='';f.load('src/ai/inference.ts').runInference=async r=>{prompt=r.system+r.input;return{text:'The current day is Friday.',model:'synthetic',provider:'synthetic',elapsedMs:0};};
 await withMemoryOrigin({kind:'conversation',threadId:'thread-a',messageId:'message-new'},()=>f.load('src/ai/openaiClient.ts').chatWithProfessorHeisenberg({message:'What is my day off?',history:[{id:'message-a',role:'user',content:sample.content},{id:'message-a:reply',role:'assistant',content:'Monday is recorded.'}]}));
 assert.doesNotMatch(prompt,/Monday/);assert.match(prompt,/Friday/);
});
test('duplicate extraction does not reinforce confidence and conflicting copies require correction',async()=>{
 const f=databaseFixture();const a=await f.service.createMemory(sample);const duplicate=await f.service.createMemory({...sample,title:' Fictional availability '});
 assert.equal(duplicate.id,a.id);assert.equal((await f.service.listMemories()).length,1);
 const learned=await f.load('src/ai/memoryLearner.tsx').learnMemoryCandidate({...sample,explicit:true});assert.equal(learned.action,'ignore');assert.equal(learned.memory.confidence,0.7);
 await assert.rejects(f.service.createMemory({...sample,content:'Contradictory value.'}),/Correct that memory/);
 const conflict=await f.load('src/ai/memoryLearner.tsx').learnMemoryCandidate({...sample,content:'Contradictory value.',explicit:true});assert.equal(conflict.action,'ignore');assert.equal((await f.service.getMemory(a.id)).content,sample.content);
});
test('Never Learn blocks retrieval and re-learning, and only explicit controls can restore it',async()=>{
 const f=databaseFixture();const {withMemoryOrigin}=f.load('src/lib/accounts/memoryOrigin.ts');const a=await f.service.createMemory(sample);
 const excluded=await withMemoryOrigin({kind:'manual'},()=>f.service.updateMemory(a.id,{neverLearn:true}));assert.equal(excluded.knowledge.revision,2);
 assert.equal((await f.load('src/ai/contextBuilder.ts').buildHeisenbergContext()).globalMemory.length,0);
 await assert.rejects(f.service.createMemory({...sample,title:'Alias title'}),/excluded/);
 assert.equal((await f.load('src/ai/memoryLearner.tsx').learnMemoryCandidate({...sample,explicit:true})).action,'ignore');
 await assert.rejects(f.service.updateMemory(a.id,{neverLearn:false}),/explicit memory control/);
 const restored=await withMemoryOrigin({kind:'manual'},()=>f.service.updateMemory(a.id,{neverLearn:false}));assert.equal(restored.knowledge.revision,3);
 assert.equal((await f.load('src/ai/contextBuilder.ts').buildHeisenbergContext()).globalMemory.length,1);
});
test('approved deletion retains only exclusion fingerprints and blocks known source replay',async()=>{
 const f=databaseFixture();const {withMemoryOrigin}=f.load('src/lib/accounts/memoryOrigin.ts');const a=await withMemoryOrigin({kind:'conversation',threadId:'t',messageId:'m'},()=>f.service.createMemory(sample));
 const plan=await f.repository.getDeletionPlan('memory',a.id);await f.repository.deleteContent('memory',a.id,plan.digest);
 const settings=await f.service.listSettings();const control=settings.find(s=>s.key==='private.memory.exclusions.v1');assert.ok(control);assert.doesNotMatch(control.value,/Monday|Fictional availability/);
 await assert.rejects(f.service.createMemory(sample),/excluded/);assert.equal((await f.service.listMemories()).length,0);
 let calls=0;f.load('src/ai/inference.ts').runInference=async()=>{calls++;throw Error('Must not call provider');};
 await assert.rejects(withMemoryOrigin({kind:'conversation',threadId:'t',messageId:'m'},()=>f.load('src/ai/openaiClient.ts').chatWithProfessorHeisenberg({message:'Replay old source'})),/No provider call/);assert.equal(calls,0);
});
test('malformed privacy controls fail closed and automatic learning remains disabled',async()=>{
 const f=databaseFixture();assert.equal((await f.load('src/ai/memoryLearner.tsx').learnMemoryCandidate({...sample,explicit:false})).action,'ignore');assert.equal((await f.service.listMemories()).length,0);
 const extract=await f.load('src/ai/memoryExtractor.ts').extractMemoryCandidates({message:'I prefer something durable',existingMemories:[],apiKey:'synthetic',model:'synthetic'});assert.equal(extract.shouldAnalyze,false);
 await f.service.setSetting('private.memory.exclusions.v1','broken');await assert.rejects(f.load('src/ai/contextBuilder.ts').buildHeisenbergContext());
});
test('stale memory corrections are rejected and successful edits preserve prior evidence',async()=>{
 const f=databaseFixture();const a=await f.service.createMemory(sample);
 const load=createLoader({overrides:{'@/lib/accounts/route':{withAccount:h=>h},'@/infrastructure/jsonFileRepository':{repository:f.repository},'@/lib/accounts/memoryOrigin':f.load('src/lib/accounts/memoryOrigin.ts')}});
 const route=load('src/app/api/memory/[memoryId]/route.ts');
 const request=body=>new Request('http://test/api/memory/'+a.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const params={params:Promise.resolve({memoryId:a.id})};
 assert.equal((await route.PATCH(request({content:'Wrong stale edit',expectedRevision:0}),params)).status,409);
 const accepted=await route.PATCH(request({content:'Corrected Friday',expectedRevision:1,certainty:'preference',kind:'interaction'}),params);assert.equal(accepted.status,200);
 const updated=await accepted.json();assert.equal(updated.knowledge.revision,2);assert.equal(updated.knowledge.history[0].content,sample.content);
 assert.equal((await route.PATCH(request({content:'Stale overwrite',expectedRevision:1}),params)).status,409);assert.equal((await f.service.getMemory(a.id)).content,'Corrected Friday');
});
test('memory exclusions and provenance remain isolated across real account contexts',async()=>{
 const states=new Map();const load=createLoader({env:{SUPABASE_URL:'https://synthetic-db.test',SUPABASE_SERVICE_ROLE_KEY:'synthetic'},fetch:async(url,opts)=>{
  const body=JSON.parse(opts.body);const id=body.p_session;const state=states.get(id)||{revision:0,data:{}};
  if(url.endsWith('/hb_read_state'))return{ok:true,json:async()=>structuredClone(state)};
  if(body.expected_revision!==state.revision)return{ok:true,json:async()=>false};states.set(id,{revision:state.revision+1,data:structuredClone(body.new_data)});return{ok:true,json:async()=>true};
 }});
 const {withAccountContext}=load('src/lib/accounts/context.ts');const {withMemoryOrigin}=load('src/lib/accounts/memoryOrigin.ts');
 const {repository}=load('src/infrastructure/jsonFileRepository.ts');const {HeisenbergService}=load('src/application/heisenbergService.ts');const service=new HeisenbergService(repository);
 const inAccount=(id,fn)=>withAccountContext({account:{id,account_type:'ADMIN',permissions:[]},sessionId:id,sessionDigest:id},fn);
 await inAccount('a',async()=>{const m=await service.createMemory(sample);await service.updateMemory(m.id,{neverLearn:true});});
 await inAccount('b',async()=>{await service.createMemory(sample);assert.equal((await service.listMemories()).length,1);assert.equal((await service.listSettings()).some(s=>s.key==='private.memory.exclusions.v1'),false);});
 await assert.rejects(inAccount('a',()=>withMemoryOrigin({kind:'manual'},()=>inAccount('b',()=>service.createMemory({...sample,title:'Different subject',content:'Different value'})))),/origin account mismatch/);
});
