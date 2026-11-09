const { test } = require('node:test');
const assert = require('node:assert/strict');
const { databaseFixture } = require('./test-fixtures.cjs');

test('action contracts reject malformed proposals, deny unknown actions and deduplicate commits across retries', async () => {
  const { load, state } = databaseFixture();
  const engine = load('src/ai/actionEngine.ts');
  assert.throws(() => engine.extractActionEnvelope('<heisenberg_actions>{broken</heisenberg_actions>'));
  assert.throws(() => engine.extractActionEnvelope('<heisenberg_actions>{"actions":[null]}</heisenberg_actions>'));
  const actions = [{ action: 'create_goal', args: { name: 'Only once' } }];
  const first = await engine.executeHeisenbergActions(actions, 'request-1');
  const second = await engine.executeHeisenbergActions(actions, 'request-1');
  assert.equal(first[0].status, 'approval_required');
  assert.equal(state().data.goals.length, 0);
  assert.equal(first[0].approvalId, second[0].approvalId);
  await load('src/application/protectedActions.ts').decideProtectedAction(first[0].approvalId, 'approved');
  assert.equal(first[0].objectId, second[0].objectId);
  assert.equal(state().data.goals.length, 1);
  assert.equal((await engine.executeHeisenbergActions([{ action: 'disable_security' }]))[0].status, 'denied');
});

test('deduplicated actions still bind every alias for dependent operations', async () => {
  const { load, state } = databaseFixture();
  const { executeHeisenbergActions } = load('src/ai/actionEngine.ts');
  const results = await executeHeisenbergActions([
    {action:'create_goal',alias:'first',args:{name:'One shared goal'}},
    {action:'create_goal',alias:'second',args:{name:'One shared goal'}},
    {action:'create_mini_goal',args:{goalId:'$second',name:'Linked milestone'}},
  ],'alias-replay-test');
  assert.equal(state().data.goals.length,0);
  const {decideProtectedAction}=load('src/application/protectedActions.ts');
  await assert.rejects(decideProtectedAction(results[2].approvalId,'approved'),/parent proposal/);
  await decideProtectedAction(results[0].approvalId,'approved');
  await decideProtectedAction(results[2].approvalId,'approved');
  assert.equal(state().data.goals.length,1);
  assert.equal(results[2].status,'approval_required');
  assert.equal(state().data.miniGoals[0].goalId,state().data.goals[0].id);
});
test('protected goal actions remain pending until owner route verification, execute atomically and reject replay', async () => {
  const { load, service } = databaseFixture();
  const goal = await service.createGoal({ name: 'Protected' });
  const engine = load('src/ai/actionEngine.ts');
  const [result] = await engine.executeHeisenbergActions([{ action: 'put_goal_on_hold', args: { goalId: goal.id } }], 'request-2');
  assert.equal(result.status, 'approval_required');
  assert.equal((await service.getGoal(goal.id)).status, 'active');
  const { decideProtectedAction } = load('src/application/protectedActions.ts');
  assert.equal((await decideProtectedAction(result.approvalId, 'approved')).status, 'approved');
  assert.equal((await service.getGoal(goal.id)).status, 'on_hold');
  await assert.rejects(decideProtectedAction(result.approvalId, 'approved'));
});
test('chat persists across readers, preserves failed messages and rejects duplicate/inflight requests', async () => {
  const { load } = databaseFixture();
  const chat = load('src/application/conversations.ts');
  const thread = await chat.createConversation();
  const id = require('node:crypto').randomUUID();
  await chat.beginMessage(thread.id, id, 'Remember this conversation');
  await assert.rejects(chat.beginMessage(thread.id, id, 'Remember this conversation'));
  await chat.finishMessage(thread.id, id);
  assert.equal((await chat.getConversation(thread.id)).messages[0].status, 'failed');
  await chat.beginMessage(thread.id, id, 'Remember this conversation');
  await chat.finishMessage(thread.id, id, { message: 'Confirmed reply', actions: [] });
  const again = await chat.beginMessage(thread.id, id, 'Remember this conversation');
  assert.equal(again.reply.content, 'Confirmed reply');
  assert.equal((await chat.getConversation(thread.id)).messages.length, 2);
});
test('concurrent research claims grant one lease and stale workers cannot finish it', async () => {
  const { load } = databaseFixture();
  const queue = load('src/ai/autonomyJobs.ts');
  await queue.enqueueResearchJob({ researchId: 'research-1', title: 'Public research', objective: 'Public objective' });
  const claimed = await Promise.all([queue.claimNextJob(), queue.claimNextJob()]);
  assert.equal(claimed.filter(Boolean).length, 1);
  const job = claimed.find(Boolean);
  await assert.rejects(queue.finishJob(job.id, 'completed', undefined, 'stale'));
  await queue.finishJob(job.id, 'completed', undefined, job.leaseId);
  assert.equal((await queue.listAutonomousJobs())[0].status, 'completed');
});

test('failed multi-step AI actions roll back to their savepoint and preserve earlier successful actions', async () => {
  const { load, state } = databaseFixture();
  state().data.settings = [{id:'jobs',key:'heisenberg.autonomy.jobs',value:JSON.stringify(Array.from({length:250},(_,i)=>({id:String(i),status:'queued',attempts:0,researchId:String(i)}))),updatedAt:''}];
  const { executeHeisenbergActions } = load('src/ai/actionEngine.ts');
  const results = await executeHeisenbergActions([{action:'create_goal',args:{name:'Keep this'}},{action:'create_research_project',args:{title:'Queue full'}}], 'savepoint-test');
  assert.equal(results[0].status, 'approval_required');
  const {decideProtectedAction}=load('src/application/protectedActions.ts');
  await decideProtectedAction(results[0].approvalId,'approved');
  await assert.rejects(decideProtectedAction(results[1].approvalId,'approved'));
  assert.equal(state().data.approvals.find(a=>a.id===results[1].approvalId).status,'pending');
  assert.equal(state().data.goals.length, 1);
  assert.equal(state().data.researchProjects.length, 0);
});

test('advertised tools match implemented action contracts and context stays bounded', () => {
  const { load } = databaseFixture();
  const { ACTION_FIELDS } = load('src/ai/contracts.ts');
  const { HEISENBERG_TOOLS } = load('src/ai/tools.ts');
  assert.deepEqual([...HEISENBERG_TOOLS.map(tool=>tool.name)].sort(), Object.keys(ACTION_FIELDS).sort());
  const { serializeHeisenbergContext } = load('src/ai/contextBuilder.ts');
  const large = Array.from({length:100},()=>({title:'Large record',content:'x'.repeat(10000)}));
  const serialized = serializeHeisenbergContext({generatedAt:'now',goals:[],globalMemory:large,patterns:large,inbox:large,ideas:large,pendingApprovals:large,notifications:large});
  assert.ok(serialized.length < 40000);
});

test('daily check-in deduplicates and monthly report snapshots reopen from protected storage', async () => {
  const { load, service } = databaseFixture();
  const { dailyCheckIn, saveMonthlyReport, listMonthlyReports } = load('src/application/insights.ts');
  const results = await Promise.all([dailyCheckIn(),dailyCheckIn()]);
  assert.equal(results.filter(result=>!result.alreadyCreated).length, 1);
  assert.equal((await service.listNotifications()).length, 1);
  const period = new Date().toISOString().slice(0,7);
  await saveMonthlyReport(period);
  assert.equal((await listMonthlyReports())[0].period, period);
});

test('research report uses saved evidence, handles missing projects and persists a snapshot', async () => {
  const { load, service } = databaseFixture();
  const { researchReport } = load('src/application/researchReports.ts');
  await assert.rejects(researchReport('missing'));
  const project = await service.createResearchProject({title:'Evidence test'});
  await service.addResearchFinding({researchId:project.id,title:'Observation',content:'Unverified note',evidenceType:'uncertain'});
  const saved = await researchReport(project.id, true);
  assert.equal(saved.findings[0].evidenceType, 'uncertain');
  assert.equal(saved.sources.length, 0);
  assert.equal((await researchReport(project.id)).saved, true);
});

test('step-up route refuses requests before any protected execution when verification fails', async () => {
  const { createLoader } = require('./test-loader.cjs');
  const { NextRequest, NextResponse } = require('next/server');
  let executions = 0;
  const loader = createLoader({ overrides: {
    '@/lib/accounts/route': {withAccount:handler=>handler},
    '@/lib/stepUp': {requireStepUp: async()=>NextResponse.json({error:'Owner verification failed'},{status:401})},
    '@/application/protectedActions': {decideProtectedAction:async()=>{executions++;}},
  }});
  const route = loader('src/app/api/approvals/[approvalId]/decide/route.ts');
  const result = await route.POST(new NextRequest('https://example.test/api/approvals/id/decide',{method:'POST',body:JSON.stringify({status:'approved',key:'wrong-test-key'})}),{params:Promise.resolve({approvalId:'id'})});
  assert.equal(result.status,401); assert.equal(executions,0);
});


test('deletion requires approval, binds cascade scope, rejects stale approvals and preserves security', async () => {
  const { load, service, state } = databaseFixture();
  const engine = load('src/ai/actionEngine.ts');
  const { decideProtectedAction } = load('src/application/protectedActions.ts');
  const goal = await service.createGoal({name:'Delete this'});
  const keep = await service.createGoal({name:'Keep this'});
  const mini = await service.createMiniGoal({goalId:goal.id,name:'Child'});
  const task = await service.createTask({miniGoalId:mini.id,name:'Task',weight:10});
  const request = () => engine.executeHeisenbergActions([{action:'delete_data',args:{objectType:'goal',objectId:goal.id}}]);
  const [first] = await request();
  assert.equal(first.status,'approval_required');
  assert.equal(state().data.goals.length,2);
  await service.updateTask(task.id,{name:'Changed after proposal'});
  await assert.rejects(decideProtectedAction(first.approvalId,'approved'),/scope changed/);
  assert.equal(state().data.goals.length,2);
  const [second] = await request();
  await decideProtectedAction(second.approvalId,'approved');
  assert.deepEqual(state().data.goals.map(x=>x.id),[keep.id]);
  assert.equal(state().data.miniGoals.length,0);
  assert.equal(state().data.tasks.length,0);
  assert.ok(state().data.auditEvents.length);
  await assert.rejects(decideProtectedAction(second.approvalId,'approved'));
  const [forbidden] = await engine.executeHeisenbergActions([{action:'delete_data',args:{objectType:'settings',objectId:'key'}}]);
  assert.equal(forbidden.status,'failed');
  const [reject] = await engine.executeHeisenbergActions([{action:'delete_data',args:{objectType:'goal',objectId:keep.id}}]);
  await decideProtectedAction(reject.approvalId,'rejected');
  assert.equal(state().data.goals.length,1);
});


test('expired deletion approvals cannot remove data and fresh-start plan removes history but preserves access settings', async () => {
  const {load,service,repository,state} = databaseFixture();
  const goal = await service.createGoal({name:'Expiry test'});
  const [proposal] = await load('src/ai/actionEngine.ts').executeHeisenbergActions([{action:'delete_data',args:{objectType:'goal',objectId:goal.id}}]);
  const approval = await repository.getApproval(proposal.approvalId);
  await repository.updateApproval({...approval,expiresAt:'2000-01-01T00:00:00.000Z'});
  const resolved = await load('src/application/protectedActions.ts').decideProtectedAction(approval.id,'approved');
  assert.equal(resolved.status,'expired');
  assert.equal(state().data.goals.length,1);
  const {plan} = require('./fresh-start.cjs');
  const source = {goals:[goal],tasks:[{id:'task'}],auditEvents:[{id:'old'}],settings:[
    {key:'ui.timezone',value:'Asia/Dubai'}, {key:'security.test',value:'keep'},
    {key:'private.chat.test',value:'old'}, {key:'private.report.test',value:'old'},
    {key:'private.actions.test',value:'old'}, {key:'private.research.report.test',value:'old'},
    {key:'private.checkin.test',value:'old'}, {key:'heisenberg.autonomy.jobs',value:'old'},
  ]};
  const fresh=plan(source);
  assert.equal(fresh.goals.length,0);assert.equal(fresh.tasks.length,0);
  assert.deepEqual(fresh.settings,source.settings.slice(0,2));
  assert.equal(fresh.auditEvents.length,1);
  assert.equal(source.goals.length,1);
});
