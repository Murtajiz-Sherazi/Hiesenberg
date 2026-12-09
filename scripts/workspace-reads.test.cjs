const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');

test('request-scoped workspace reads deduplicate concurrent downloads, isolate copies and invalidate after writes',async()=>{
 let reads=0,state={revision:1,data:{goals:[]}},fail=false;
 let context={account:{id:'owner',account_type:'ADMIN'},sessionId:'s',sessionDigest:'d',cacheWorkspaceReads:true};
 const load=createLoader({overrides:{
  '@/lib/accounts/context':{requireAccountContext:()=>context},
  '@/lib/accounts/database':{accountRPC:async(name,args)=>{
   if(name==='hb_read_state'){reads++;if(fail){fail=false;throw Error('temporary outage');}return structuredClone(state);}
   if(name==='hb_write_state'){state={revision:state.revision+1,data:structuredClone(args.new_data)};return true;}
   throw Error('Unexpected RPC');
  }},
 }});
 const {JsonFileRepository}=load('src/infrastructure/jsonFileRepository.ts'),repo=new JsonFileRepository();
 await Promise.all([repo.listGoals(),repo.listGoals()]);assert.equal(reads,1);
 await repo.runTransaction(async()=>{assert.equal(repo.snapshotRevision(),1);});
 const first=await repo.listGoals();first.push({id:'local-only'});assert.equal((await repo.listGoals()).length,0);
 await repo.createGoal({name:'Saved',status:'active',priority:'high'});
 assert.equal((await repo.listGoals()).length,1);assert.equal(reads,2);
 context={...context,workspaceRead:undefined,account:{id:'another',account_type:'ADMIN'}};
 await repo.listGoals();assert.equal(reads,3,'another authenticated request downloads its own snapshot');
 context={...context,workspaceRead:undefined};fail=true;
 await assert.rejects(repo.listGoals());await repo.listGoals();assert.equal(reads,5,'failed reads are never cached');
});
