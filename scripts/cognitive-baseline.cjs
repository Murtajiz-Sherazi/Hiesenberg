// Synthetic, in-memory baseline. No .env files, provider calls or production credentials.
const {databaseFixture}=require('./test-fixtures.cjs');
const {createLoader}=require('./test-loader.cjs');
(async()=>{
 const f=databaseFixture();
 for(let i=0;i<16;i++)await f.service.createMemory({scope:'global',title:`Fictional preference ${i}`,content:`Synthetic unrelated preference number ${i}.`,strength:'weak',confidence:0.5});
 const relevant=await f.service.createMemory({scope:'global',title:'Availability',content:'Saturday allocation is four hours.',strength:'strong',confidence:0.9});
 const {buildHeisenbergContext,serializeHeisenbergContext}=f.load('src/ai/contextBuilder.ts');
 const context=await buildHeisenbergContext({query:'How long can I work on weekends?'});
 const never=databaseFixture();
 await never.service.createMemory({scope:'global',title:'Fictional preference',content:'Synthetic retained value.',strength:'strong',neverLearn:true,confidence:0.8});
 const learned=await never.load('src/ai/memoryLearner.tsx').learnMemoryCandidate({title:'Fictional preference',content:'Synthetic retained value.',explicit:true});
 const correction=databaseFixture();
 await correction.service.createMemory({scope:'global',title:'Fictional preference',content:'Previously preferred short explanations.',strength:'moderate',confidence:0.7});
 const corrected=await correction.load('src/ai/memoryLearner.tsx').learnMemoryCandidate({title:'Fictional preference',content:'Now prefers detailed explanations.',explicit:true});
 const identity=createLoader()('src/ai/identity.ts');
 console.log(JSON.stringify({
  fixture:'synthetic-only',productionReads:0,productionWrites:0,providerCalls:0,
  retrieval:{availableMemories:17,selectedMemories:context.globalMemory.length,relevantAvailabilityRetrieved:context.globalMemory.some(m=>m.id===relevant.id),serializedContextBytes:Buffer.byteLength(serializeHeisenbergContext(context))},
  dormantLearner:{blockedMemoryRecreated:learned.action==='create',correctionAction:corrected.action,correctionConfidence:corrected.memory?.confidence,warning:'These modules are not connected to live Professor chat.'},
  instructionBytes:{full:Buffer.byteLength(identity.PROFESSOR_HEISENBERG_IDENTITY),routine:Buffer.byteLength(identity.PROFESSOR_ROUTINE_IDENTITY)},
 },null,2));
})().catch(()=>{console.error('Synthetic baseline failed; no private data was loaded.');process.exitCode=1;});
