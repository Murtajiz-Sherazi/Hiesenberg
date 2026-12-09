const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');
const {databaseFixture}=require('./test-fixtures.cjs');

test('follow-ups obey local windows, urgency, unanswered limits and reset after a reply',()=>{
 const load=createLoader(),{reviewDue,parseReview}=load('src/omnipresence/accountability.ts');
 const {DEFAULT_ACCOUNTABILITY}=load('src/omnipresence/policy.ts');
 const settings={...DEFAULT_ACCOUNTABILITY,enabled:true,daysOff:[]};
 const now=new Date('2026-11-09T10:00:00Z'); // 14:00 Dubai
 const user={id:'u',role:'user',content:"I'll contact the supplier tomorrow",status:'sent',createdAt:'2026-11-08T10:00:00Z'};
 const question=(id,at,urgency='normal')=>({id,role:'assistant',status:'sent',createdAt:at,proactive:{topic:'supplier',urgency,anchor:'u'}});
 const thread={messages:[user]};
 assert.equal(reviewDue(settings,thread,now),true);
 assert.equal(reviewDue({...settings,enabled:false},thread,now),false);
 assert.equal(reviewDue({...settings,pauseUntil:'2026-11-10T10:00:00Z'},thread,now),false);
 assert.equal(reviewDue({...settings,daysOff:[1]},thread,now),false);
 assert.equal(reviewDue(settings,thread,new Date('2026-11-09T22:00:00Z')),false);
 thread.messages.push(question('q','2026-11-09T07:00:00Z'));
 assert.equal(reviewDue(settings,thread,now),false,'normal unanswered question waits four hours');
 thread.messages[1].proactive.urgency='urgent';
 assert.equal(reviewDue(settings,thread,now),true,'urgent unanswered question can resume after two hours');
 thread.messages.push(question('q2','2026-11-09T04:00:00Z'),question('q3','2026-11-09T05:00:00Z'));
 assert.equal(reviewDue(settings,thread,now),false,'three unanswered contacts stop escalation');
 thread.messages.push({...user,id:'answer',createdAt:'2026-11-09T07:30:00Z'});
 assert.equal(reviewDue(settings,thread,now),true,'reply resets unanswered count');
 thread.messages.push({...user,id:'inflight',status:'pending',createdAt:now.toISOString()});
 assert.equal(reviewDue(settings,thread,now),false);
 thread.messages.at(-1).createdAt='2026-11-09T09:58:00Z';
 assert.equal(reviewDue(settings,thread,now),true,'a cancelled stale pending message cannot silence reviews indefinitely');
 assert.equal(parseReview('{"send":false}').send,false);
 assert.throws(()=>parseReview('{"send":true,"topic":"x","urgency":"normal","message":"<heisenberg_actions>bad</heisenberg_actions>"}'));
 assert.throws(()=>parseReview('{"send":true,"topic":"x","urgency":"invented","message":"x"}'));
});

test('all supported record mutations require exact proposal approval; rejection and replay preserve records',async()=>{
 const {load,service,state}=databaseFixture();
 const {ACTION_FIELDS}=load('src/ai/contracts.ts');
 const {evaluateAIActionPermission}=load('src/ai/permissions.ts');
 for(const action of Object.keys(ACTION_FIELDS)) assert.equal(evaluateAIActionPermission(action).decision==='allow',/^(list_|get_)/.test(action),action);
 const engine=load('src/ai/actionEngine.ts'),{decideProtectedAction}=load('src/application/protectedActions.ts');
 const goal=await service.createGoal({name:'Original',targetDate:'2026-12-01'});
 const [proposal]=await engine.executeHeisenbergActions([{action:'update_goal',args:{goalId:goal.id,changes:{name:'Approved name',targetDate:'2026-12-15'}}}]);
 assert.equal((await service.getGoal(goal.id)).name,'Original');
 await decideProtectedAction(proposal.approvalId,'approved');
 assert.equal((await service.getGoal(goal.id)).name,'Approved name');
 await assert.rejects(decideProtectedAction(proposal.approvalId,'approved'));
 const [rejected]=await engine.executeHeisenbergActions([{action:'capture_inbox_item',args:{title:'Do not save'}}]);
 await decideProtectedAction(rejected.approvalId,'rejected');
 assert.equal(state().data.inboxItems.length,0);
});

test('scheduled inference receives commitment evidence, cannot mutate records and respects no-op/privacy/cooldown',async()=>{
 const threadId='11111111-1111-4111-8111-111111111111',jobId='22222222-2222-4222-8222-222222222222';
 const now=new Date('2026-11-09T10:00:00Z');
 let enabled=true,reserved=true,excluded=false,calls=0,budgets=0,commits=[],transactions=0;
 let response=JSON.stringify({send:true,topic:'supplier',urgency:'normal',message:'You planned to contact the supplier yesterday. How did it go?'});
 const history=[{id:'promise',role:'user',status:'sent',createdAt:'2026-11-07T10:00:00Z',content:"I'll contact the supplier tomorrow"}];
 const load=createLoader({overrides:{
  '@/lib/accounts/context':{requireAccountContext:()=>({actor:'cloud',account:{id:'owner',account_type:'ADMIN'},sessionId:jobId,sessionDigest:'proof'})},
  '@/lib/accounts/database':{accountRPC:async(name,args)=>{
   if(name==='hb_omni_job_info')return {threadId,settings:{...load('src/omnipresence/policy.ts').DEFAULT_ACCOUNTABILITY,enabled,daysOff:[]}};
   if(name==='hb_cloud_read_state')throw Error('Review must reuse the transaction revision instead of downloading another full snapshot');
   if(name==='hb_omni_review_reserve')return reserved;
   if(name==='hb_omni_review_commit'){commits.push(args);return true;}
   throw Error('Unexpected RPC '+name);
  }},
  '@/application/conversations':{getConversation:async()=>({id:threadId,messages:history})},
  '@/ai/contextBuilder':{buildHeisenbergContext:async()=>({goals:[]}),serializeHeisenbergContext:()=>'{"goals":[]}',serializeConversationContext:()=>'{"goals":[]}'},
  '@/application/aiBudget':{reserveAICall:async()=>{budgets++;}},
  '@/infrastructure/jsonFileRepository':{repository:{runTransaction:async fn=>{transactions++;return fn();},snapshotRevision:()=>17}},
  '@/application/heisenbergService':{HeisenbergService:class{async listSettings(){return [];}async listMemories(){return [];}}},
  '@/domain/memoryKnowledge':{exclusionsFrom:()=>[],sourceExcluded:()=>excluded},
  '@/ai/inference':{runInference:async request=>{calls++;assert.match(request.input,/supplier tomorrow/);assert.match(request.system,/No action tools/);return {text:response};}},
 }});
 const {reviewAccountability}=load('src/application/accountabilityReview.ts');
 assert.equal(await reviewAccountability(threadId,now),true);
 assert.equal(commits[0].p_revision,17);assert.equal(commits[0].p_message.proactive.anchor,'promise');
 assert.equal(commits[0].p_message.role,'assistant');assert.equal(budgets,1);
 response='{"send":false}';assert.equal(await reviewAccountability(threadId,now),false);assert.equal(commits.length,1);
 reserved=false;assert.equal(await reviewAccountability(threadId,now),false);assert.equal(calls,2);
 reserved=true;excluded=true;assert.equal(await reviewAccountability(threadId,now),false);assert.equal(calls,2);
 excluded=false;enabled=false;const before=transactions;assert.equal(await reviewAccountability(threadId,now),false);assert.equal(calls,2);assert.equal(transactions,before,'disabled follow-ups never download the workspace');
});

test('commitment retrieval preserves older promises and their answers within a bounded prompt',()=>{
 const {reviewHistory}=createLoader()('src/omnipresence/accountability.ts');
 const messages=Array.from({length:80},(_,i)=>({id:String(i),role:i%2?'assistant':'user',status:'sent',content:'Unrelated conversation',createdAt:'2026-11-09T00:00:00Z'}));
 messages[0].content="I'll contact the supplier tomorrow";messages[2].content='Supplier confirmed; that is done.';
 const retrieved=reviewHistory(messages);
 assert.ok(retrieved.some(m=>m.id==='0'));assert.ok(retrieved.some(m=>m.id==='2'));
 assert.ok(Buffer.byteLength(JSON.stringify(retrieved))<=40000);
});
