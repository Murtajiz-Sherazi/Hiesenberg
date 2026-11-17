const {test}=require('node:test');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const {databaseFixture}=require('./test-fixtures.cjs');
async function proposalFixture(actions){
 const f=databaseFixture(),chat=f.load('src/application/conversations.ts'),thread=await chat.createConversation();const source=randomUUID();
 await chat.beginMessage(thread.id,source,'Let us plan my portfolio');
 const proposed=typeof actions==='function'?await actions(f):actions;
 const results=await f.load('src/lib/accounts/memoryOrigin.ts').withMemoryOrigin({kind:'conversation',threadId:thread.id,messageId:source},()=>f.load('src/ai/actionEngine.ts').executeHeisenbergActions(proposed));
 await chat.finishMessage(thread.id,source,{message:'Here are the exact proposed changes. Reply yes, save it to approve.',actions:results});
 return {...f,chat,thread,source,results,decide:f.load('src/application/conversationApprovals.ts').applyConversationApproval};
}
test('yes save it approves an exact source-bound portfolio plan atomically, resolving parent aliases',async()=>{
 const f=await proposalFixture([{action:'create_goal',alias:'g',args:{name:'Portfolio'}},{action:'create_mini_goal',alias:'m',args:{goalId:'$g',name:'Select work'}},{action:'create_task',args:{miniGoalId:'$m',name:'Pick three projects'}}]);
 assert.equal(f.state().data.goals.length,0);
 const request=randomUUID();await f.chat.beginMessage(f.thread.id,request,'yes, save it');
 const result=await f.decide(f.thread.id,request,'yes, save it');assert.match(result.message,/Saved/);
 assert.equal(f.state().data.goals.length,1);assert.equal(f.state().data.tasks.length,1);assert.equal(f.state().data.tasks[0].miniGoalId,f.state().data.miniGoals[0].id);
 await f.chat.finishMessage(f.thread.id,request,result);
 assert.equal(await f.decide(f.thread.id,request,'yes'),undefined);assert.equal(f.state().data.goals.length,1);
});
test('changed proposals, cross-thread yes, incidental agreement, and sensitive actions never execute',async()=>{
 const f=await proposalFixture([{action:'create_goal',args:{name:'Portfolio'}}]);
 const other=await f.chat.createConversation(),otherRequest=randomUUID();await f.chat.beginMessage(other.id,otherRequest,'yes');
 assert.equal(await f.decide(other.id,otherRequest,'yes'),undefined);
 assert.equal(await f.decide(f.thread.id,randomUUID(),'yes that makes sense'),undefined);
 const request=randomUUID();await f.chat.beginMessage(f.thread.id,request,'yes');
 const approval=await f.repository.getApproval(f.results[0].approvalId);await f.repository.updateApproval({...approval,proposedChange:JSON.stringify({action:'create_goal',args:{name:'Tampered'}})});
 await assert.rejects(f.decide(f.thread.id,request,'yes'),/exact ordinary proposal/);assert.equal(f.state().data.goals.length,0);
 const protectedFixture=await proposalFixture(async f=>{const g=await f.service.createGoal({name:'Keep me'});return [{action:'delete_data',args:{objectType:'goal',objectId:g.id}}];});
 const yes=randomUUID();await protectedFixture.chat.beginMessage(protectedFixture.thread.id,yes,'yes');
 assert.match((await protectedFixture.decide(protectedFixture.thread.id,yes,'yes')).message,/protected change/);
});
test('a failed plan approval rolls back earlier parent creations',async()=>{
 const f=await proposalFixture([{action:'create_goal',args:{name:'Must roll back'}},{action:'create_task',args:{miniGoalId:'missing',name:'Invalid child'}}]);
 const yes=randomUUID();await f.chat.beginMessage(f.thread.id,yes,'yes, save it');
 await assert.rejects(f.decide(f.thread.id,yes,'yes, save it'));
 assert.equal(f.state().data.goals.length,0);assert.ok(f.state().data.approvals.every(a=>a.status==='pending'));
});
test('automatic dialogue memory retains corrected current preferences, bounds notes, and rejects secrets',async()=>{
 const f=databaseFixture(),memory=f.load('src/application/dialogueMemory.ts'),thread=randomUUID();
 const parsed=memory.extractDialogueNotes('Understood.<heisenberg_continuity>[{"key":"format","kind":"preference","text":"Website portfolio"},{"key":"private","kind":"context","text":"password is hidden"}]</heisenberg_continuity>');
 assert.equal(parsed.message,'Understood.');assert.equal(parsed.notes.length,1);
 await memory.saveDialogueNotes(thread,'first',parsed.notes);
 await memory.saveDialogueNotes(thread,'second',[{key:'format',kind:'preference',text:'Video portfolio instead of a website'}]);
 const facts=await memory.dialogueContext('portfolio');assert.equal(facts.length,1);assert.match(facts[0].text,/Video/);assert.equal(facts[0].messageId,'second');
 assert.equal(memory.extractDialogueNotes('Reply<heisenberg_continuity>{broken</heisenberg_continuity>').message,'Reply');
 assert.equal(memory.extractDialogueNotes('Reply<heisenberg_continuity>{unfinished').message,'Reply');
});

test('ordinary conversation remembers user context even when the model emits no memory metadata',async()=>{
 const f=databaseFixture({actor:'cloud'}),chat=f.load('src/application/conversations.ts');
 f.load('src/ai/inference.ts').runInference=async()=>({text:'Let’s keep this realistic and focus on three projects.',provider:'synthetic',model:'test',elapsedMs:1});
 const thread=await chat.createConversation();
 await f.load('src/application/professorConversation.ts').processProfessorMessage({threadId:thread.id,requestId:randomUUID(),message:'I am building a portfolio and can spend four hours per week.',mode:'fast'});
 const memory=await f.load('src/application/dialogueMemory.ts').dialogueContext('portfolio time');
 assert.ok(memory.some(m=>m.text.includes('four hours')));
 assert.equal(f.state().data.goals.length,0,'remembering a conversation never creates an unapproved goal');
});

test('web and Telegram both repair capability denial into a real proposal, then save only after approval',async()=>{
 for(const actor of ['web','cloud']){
  const f=databaseFixture({actor}),chat=f.load('src/application/conversations.ts'),thread=await chat.createConversation();let calls=0;
  f.load('src/ai/inference.ts').runInference=async request=>{
   calls++;assert.match(request.system,/connected to the Heisenberg record-management backend/);
   return {text:calls===1?"I don't have direct access to your goal management system.":'<heisenberg_actions>{"actions":[{"action":"create_goal","args":{"name":"Portfolio and LinkedIn","targetDate":"2026-12-01"}}]}</heisenberg_actions>',provider:'synthetic',model:'test',elapsedMs:1};
  };
  const process=f.load('src/application/professorConversation.ts').processProfessorMessage;
  const result=await process({threadId:thread.id,requestId:randomUUID(),message:'perfect, create the goal',mode:'fast'});
  assert.equal(calls,2);assert.equal(result.actions[0].status,'approval_required');assert.equal(f.state().data.goals.length,0);assert.match(result.message,/2026-12-01/);
  const saved=await process({threadId:thread.id,requestId:randomUUID(),message:'yes, save it',mode:'fast'});
  assert.match(saved.message,/Saved/);assert.equal(f.state().data.goals.length,1);assert.equal(f.state().data.goals[0].name,'Portfolio and LinkedIn');assert.equal(calls,2,'approval executes without another model call');
 }
});

test('capability integrity distinguishes our goal backend from unsupported external account registration',()=>{
 const f=databaseFixture(),{deniesRecordCapabilities}=f.load('src/ai/capabilityIntegrity.ts');
 assert.equal(deniesRecordCapabilities("I don't have direct access to your goal management system."),true);
 assert.equal(deniesRecordCapabilities('I cannot create goals.'),true);
 assert.equal(deniesRecordCapabilities('I cannot create a LinkedIn account directly; I can create goals and tasks in Heisenberg.'),false);
});
