const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./test-loader.cjs');
const load = createLoader();
const { computeGoalProgress, computeGoalProgressSummary } = load('src/domain/progressEngine.ts');
const { extractProgress } = load('src/lib/progress.ts');
const task = (id, status, weight, miniGoalId = 'mini') => ({ id, status, weight, miniGoalId, name: id, createdAt: '2026-01-01T00:00:00Z' });

test('progress API shape renders 100% after completion and 25% weighted completion', () => {
  const summary = computeGoalProgressSummary([{ id: 'mini' }], [task('a', 'completed', 1), task('b', 'completed', 3)]);
  assert.equal(extractProgress(summary), 100);
  assert.equal(summary.miniGoals[0].progressPercent, 100);
  assert.equal(extractProgress(computeGoalProgress([task('a', 'completed', 1), task('b', 'not_started', 3)])), 25);
});
test('empty, removed, overdue and reopened work use deterministic progress', () => {
  assert.equal(computeGoalProgress([]).isComplete, false);
  assert.equal(extractProgress(computeGoalProgress([task('a', 'cancelled', 3)])), 0);
  const tasks = [task('a', 'completed', 1), task('b', 'skipped', 99)];
  assert.equal(extractProgress(computeGoalProgress(tasks)), 100);
  tasks[0].status = 'in_progress';
  tasks[0].deadline = '2026-01-02T00:00:00Z';
  assert.equal(computeGoalProgress(tasks, new Date('2026-01-03')).overdueTaskCount, 1);
  assert.equal(extractProgress(computeGoalProgress(tasks)), 0);
});

test('legacy zero/missing task weights use unit weight, without implying empty completion', () => {
  assert.equal(computeGoalProgress([task('legacy','completed',0)]).progressPercent,100);
  assert.equal(computeGoalProgress([task('legacy','completed',undefined)]).progressPercent,100);
});

test('idea lifecycle gives evidence-based review warnings without deleting history', () => {
  const { ideaLifecycle } = load('src/domain/ideaLifecycle.ts');
  const idea = {status:'new',createdAt:'2026-01-01T00:00:00Z'};
  assert.equal(ideaLifecycle(idea,new Date('2026-01-04')).stage,'review due');
  assert.equal(ideaLifecycle(idea,new Date('2026-01-08')).stage,'warning');
  assert.equal(ideaLifecycle(idea,new Date('2026-01-12')).stage,'inactive');
  assert.equal(idea.status,'new');
});

const { databaseFixture } = require("./test-fixtures.cjs");

test('goal/task workflow persists, reloads, completes idempotently and aggregates progress', async () => {
  const { service, repository, state, commits } = databaseFixture();
  const goal = await service.createGoal({ name: 'Test goal', priority: 'medium' });
  const mini = await service.createMiniGoal({ goalId: goal.id, name: 'Milestone' });
  const work = await service.createTask({ miniGoalId: mini.id, name: 'Work', weight: 10 });
  await service.completeTask(work.id);
  const count = commits();
  await service.completeTask(work.id);
  assert.equal(commits(), count);
  assert.equal((await service.getGoalProgressSummary(goal.id)).goal.progressPercent, 100);
  assert.equal((await repository.getTask(work.id)).status, 'completed');
  assert.equal(state().data.goals.length, 1);
});
test('transaction retries preserve a concurrent device write without partial changes', async () => {
  const { service, repository, conflict, state } = databaseFixture();
  conflict();
  await service.setSetting('local', 'saved');
  assert.equal((await repository.getSetting('other-device')).value, 'preserve');
  assert.equal((await repository.getSetting('local')).value, 'saved');
  const before = JSON.stringify(state());
  await assert.rejects(repository.runTransaction(async () => {
    await service.setSetting('rollback', 'must not persist');
    throw Error('abort');
  }));
  assert.equal(JSON.stringify(state()), before);
});

test('concurrent completion has one state transition and one completion audit event', async () => {
  const { service, state } = databaseFixture();
  const goal = await service.createGoal({name:'Concurrent'});
  const mini = await service.createMiniGoal({goalId:goal.id,name:'Milestone'});
  const work = await service.createTask({miniGoalId:mini.id,name:'One transition',weight:1});
  await Promise.all([service.completeTask(work.id),service.completeTask(work.id)]);
  assert.equal(state().data.auditEvents.filter(event=>event.type==='task_completed').length,1);
});

test('malformed stored collections are rejected rather than normalized into empty data', async () => {
  const { repository, state, commits } = databaseFixture();
  state().data.goals = 'corrupt';
  await assert.rejects(repository.listGoals());
  assert.equal(commits(),0);
});
