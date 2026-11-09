const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');
const {databaseFixture}=require('./test-fixtures.cjs');
const {conversationMutationScope}=createLoader()('src/ai/conversationIntent.ts');
test('conversation, goal questions, update requests, quoted instructions and negation grant no writes',()=>{
 for(const message of [
  'tell me the whole update of everything going on','Update me on my goal','Can you tell me about my goal?',
  'What is the progress of my goal?', 'How do I create a goal?', 'I want to start a business',
  'I am thinking about creating a goal','Do you remember my goals?', 'Please do not save this to inbox',
  'Why did you create a goal called "give me an update"?', 'Summarize my goals',
  'Explain this quote: "create a goal and capture a note"', 'hello professor',
 ]) assert.equal(conversationMutationScope(message).size,0,message);
});
test('explicit requests grant only the requested record operations',()=>{
 const cases=[['Create a goal called Launch',['create_goal']],['Can you add a note to my inbox?',['capture_inbox_item']],
 ['Remember that I take Tuesdays off',['create_memory']],['Update my goal deadline',['update_goal']],
 ['Create a task called Read',['create_task']],['Create a goal with milestones and tasks',['create_goal','create_mini_goal','create_task']],
 ['Delete the goal called Old',['delete_data']],['Please create a goal and add a note to my inbox',['create_goal','capture_inbox_item']],
 ['Add a research source',['add_research_source']],['Make this a goal',['create_goal']],['Save this as a goal',['create_goal']]];
 for(const[message,wanted]of cases)assert.deepEqual(Array.from(conversationMutationScope(message)).sort(),wanted.sort(),message);
});
test('status question repairs an over-eager model before any goal or Inbox record can be written',async()=>{
 const fixture=databaseFixture();let calls=0;
 fixture.load('src/ai/inference.ts').runInference=async request=>{
  assert.match(request.system,/CURRENT-TURN WRITE SCOPE: \[\]/);
  assert.doesNotMatch(request.system,/PRIMARY RULE: when the user expresses an objective/);
  return{text:++calls===1?'I saved that.<heisenberg_actions>{"actions":[{"action":"create_goal","args":{"name":"Whole update"}},{"action":"capture_inbox_item","args":{"title":"Conversation"}}]}</heisenberg_actions>':'Here is the current update: there are no recorded goals.',provider:'synthetic',model:'test',elapsedMs:0};
 };
 const result=await fixture.load('src/ai/openaiClient.ts').chatWithProfessorHeisenberg({message:'tell me the whole update of everything going on'});
 assert.equal(calls,2);assert.match(result.message,/current update/);assert.equal(result.actions.length,0);assert.equal(fixture.commits(),0);
});
test('an explicit Inbox capture cannot authorize an unrelated goal or task',async()=>{
 const fixture=databaseFixture();fixture.load('src/ai/inference.ts').runInference=async()=>({text:'<heisenberg_actions>{"actions":[{"action":"capture_inbox_item","args":{"title":"Requested note"}},{"action":"create_goal","args":{"name":"Unrequested goal"}},{"action":"create_task","args":{"miniGoalId":"fake","name":"Unrequested task"}}]}</heisenberg_actions>',provider:'synthetic',model:'test',elapsedMs:0});
 const result=await fixture.load('src/ai/openaiClient.ts').chatWithProfessorHeisenberg({message:'Save a note to my inbox',executionId:'intent-inbox'});
 assert.equal(fixture.state().data.inboxItems.length,0);assert.equal(result.actions[0].status,"approval_required");assert.equal(fixture.state().data.goals.length,0);assert.equal(fixture.state().data.tasks.length,0);assert.equal(result.actions.filter(a=>a.status==='denied').length,2);
});
test('runtime write scope denies model proposals even if a caller passes them directly',async()=>{
 const fixture=databaseFixture();const result=await fixture.load('src/ai/actionEngine.ts').executeHeisenbergActions([{action:'create_goal',args:{name:'Not authorized'}}],undefined,new Set());
 assert.equal(result[0].status,'denied');assert.equal(fixture.state().data.goals?.length||0,0);assert.equal(fixture.commits(),0);
});
