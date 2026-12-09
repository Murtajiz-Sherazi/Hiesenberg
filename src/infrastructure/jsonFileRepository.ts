import { requireAccountContext } from "@/lib/accounts/context";
import { accountRPC } from "@/lib/accounts/database";
import { memoryOrigin } from "@/lib/accounts/memoryOrigin";
import { addMemoryExclusion, exclusionsFrom, memoryExcluded, memoryKey, memoryValue, versionMemory, MemoryPolicyError } from "@/domain/memoryKnowledge";
import { deletionPlan, CONTENT_COLLECTIONS } from "../application/deletionPlan";

import { AsyncLocalStorage } from "node:async_hooks";
import type {
  Activity,
  AIMemory,
  ApprovalRequest,
  AuditEvent,
  Commitment,
  Decision,
  Experiment,
  Goal,
  GoalHealthSnapshot,
  Idea,
  InboxItem,
  Intervention,
  MiniGoal,
  Notification,
  Override,
  Pattern,
  Proof,
  RecoveryRecord,
  ResearchFinding,
  ResearchProject,
  ResearchSource,
  SecurityEvent,
  SystemSetting,
  Task,
} from "../domain/entities";

import type { HeisenbergRepository } from "../domain/repository";

interface Database {
  goals: Goal[];
  miniGoals: MiniGoal[];
  tasks: Task[];

  proofs: Proof[];
  activities: Activity[];
  commitments: Commitment[];

  ideas: Idea[];
  inboxItems: InboxItem[];

  researchProjects: ResearchProject[];
  researchFindings: ResearchFinding[];
  researchSources: ResearchSource[];

  decisions: Decision[];

  memories: AIMemory[];
  patterns: Pattern[];
  experiments: Experiment[];

  approvals: ApprovalRequest[];
  overrides: Override[];

  notifications: Notification[];
  interventions: Intervention[];

  goalHealthSnapshots: GoalHealthSnapshot[];

  securityEvents: SecurityEvent[];
  auditEvents: AuditEvent[];

  recoveryRecords: RecoveryRecord[];

  settings: SystemSetting[];
}

function createEmptyDatabase(): Database {
  return {
    goals: [],
    miniGoals: [],
    tasks: [],

    proofs: [],
    activities: [],
    commitments: [],

    ideas: [],
    inboxItems: [],

    researchProjects: [],
    researchFindings: [],
    researchSources: [],

    decisions: [],

    memories: [],
    patterns: [],
    experiments: [],

    approvals: [],
    overrides: [],

    notifications: [],
    interventions: [],

    goalHealthSnapshots: [],

    securityEvents: [],
    auditEvents: [],

    recoveryRecords: [],

    settings: [],
  };
}

function normalizeDatabase(
  input: Partial<Database>
): Database {
  const empty = createEmptyDatabase();
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid stored state; refusing to replace data.");
  for (const key of Object.keys(empty) as Array<keyof Database>) {
    if (key in input && !Array.isArray(input[key])) throw new Error("Invalid stored collection; refusing to replace data.");
  }

  return {
    ...input,
    goals: Array.isArray(input.goals)
      ? input.goals
      : empty.goals,

    miniGoals: Array.isArray(input.miniGoals)
      ? input.miniGoals
      : empty.miniGoals,

    tasks: Array.isArray(input.tasks)
      ? input.tasks
      : empty.tasks,

    proofs: Array.isArray(input.proofs)
      ? input.proofs
      : empty.proofs,

    activities: Array.isArray(input.activities)
      ? input.activities
      : empty.activities,

    commitments: Array.isArray(input.commitments)
      ? input.commitments
      : empty.commitments,

    ideas: Array.isArray(input.ideas)
      ? input.ideas
      : empty.ideas,

    inboxItems: Array.isArray(input.inboxItems)
      ? input.inboxItems
      : empty.inboxItems,

    researchProjects: Array.isArray(
      input.researchProjects
    )
      ? input.researchProjects
      : empty.researchProjects,

    researchFindings: Array.isArray(
      input.researchFindings
    )
      ? input.researchFindings
      : empty.researchFindings,

    researchSources: Array.isArray(
      input.researchSources
    )
      ? input.researchSources
      : empty.researchSources,

    decisions: Array.isArray(input.decisions)
      ? input.decisions
      : empty.decisions,

    memories: Array.isArray(input.memories)
      ? input.memories
      : empty.memories,

    patterns: Array.isArray(input.patterns)
      ? input.patterns
      : empty.patterns,

    experiments: Array.isArray(input.experiments)
      ? input.experiments
      : empty.experiments,

    approvals: Array.isArray(input.approvals)
      ? input.approvals
      : empty.approvals,

    overrides: Array.isArray(input.overrides)
      ? input.overrides
      : empty.overrides,

    notifications: Array.isArray(
      input.notifications
    )
      ? input.notifications
      : empty.notifications,

    interventions: Array.isArray(
      input.interventions
    )
      ? input.interventions
      : empty.interventions,

    goalHealthSnapshots: Array.isArray(
      input.goalHealthSnapshots
    )
      ? input.goalHealthSnapshots
      : empty.goalHealthSnapshots,

    securityEvents: Array.isArray(
      input.securityEvents
    )
      ? input.securityEvents
      : empty.securityEvents,

    auditEvents: Array.isArray(input.auditEvents)
      ? input.auditEvents
      : empty.auditEvents,

    recoveryRecords: Array.isArray(
      input.recoveryRecords
    )
      ? input.recoveryRecords
      : empty.recoveryRecords,

    settings: Array.isArray(input.settings)
      ? input.settings
      : empty.settings,
  };
}

export class StateConflictError extends Error {
  constructor() { super("Concurrent update detected. Retry the action."); this.name = "StateConflictError"; }
}

export class JsonFileRepository
  implements HeisenbergRepository
{
  private readonly transactions = new AsyncLocalStorage<{ database: Database; dirty: boolean; accountId: string }>();

  constructor(_filePath?: string) {
    return new Proxy(this, {
      get: (target, key, receiver) => {
        const value = Reflect.get(target, key, receiver);
        if (typeof value === "function" && /^(create|update|delete|list|get)/.test(String(key))) {
          return (...args: unknown[]) => target.runTransaction(() => value.apply(target, args));
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }

  snapshotRevision(): number {
    const current = this.transactions.getStore();
    if (!current || current.accountId !== requireAccountContext().account.id)
      throw new Error("An account transaction is required.");
    const revision = (current.database as Database & {__revision?:number}).__revision;
    if (typeof revision !== "number") throw new Error("Workspace revision missing.");
    return revision;
  }

  async runTransaction<T>(operation: () => Promise<T>, savepoint = false): Promise<T> {
    const current = this.transactions.getStore();
    if (current) {
      if (current.accountId !== requireAccountContext().account.id) throw new Error("Transaction account mismatch.");
      if (!savepoint) return operation();
      const backup = structuredClone(current.database);
      Object.defineProperty(backup, "__revision", { value: (current.database as Database & { __revision?: number }).__revision, enumerable: false });
      const wasDirty = current.dirty;
      try { return await operation(); }
      catch (error) { current.database = backup; current.dirty = wasDirty; throw error; }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const state = { database: await this.readDatabase(), dirty: false, accountId: requireAccountContext().account.id };
      const result = await this.transactions.run(state, operation);
      try {
        if (state.dirty) await this.writeDatabase(state.database);
        return result;
      } catch (error) {
        // Retry only a confirmed CAS conflict, never a network/unknown outcome.
        if (!(error instanceof StateConflictError) || attempt === 2) throw error;
      }
    }
    throw new StateConflictError();
  }

  private async readDatabase(): Promise<Database> {
    const state = this.transactions.getStore();
    if (state) return state.database;
    const context = requireAccountContext();
    const read = () => accountRPC<{revision:number;data:Partial<Database>}>(context.actor === "cloud" ? "hb_cloud_read_state" : "hb_read_state", {p_session:context.sessionId,p_digest:context.sessionDigest});
    if (context.cacheWorkspaceReads && !context.workspaceRead) {
      context.workspaceRead = read().catch(error => { context.workspaceRead = undefined; throw error; });
    }
    const row = context.cacheWorkspaceReads
      ? structuredClone(await context.workspaceRead) as {revision:number;data:Partial<Database>}
      : await read();
    const rows = row ? [row] : [];
    if (!rows.length) throw new Error("Cloud database is not initialized. Apply supabase/schema.sql.");
    const result = normalizeDatabase(rows[0].data);
    Object.defineProperty(result, "__revision", {value: rows[0].revision, enumerable:false});
    return result;
  }

  private async writeDatabase(database: Database): Promise<void> {
    const state = this.transactions.getStore();
    if (state) { state.dirty = true; return; }
    const context = requireAccountContext();
    if (context.account.account_type === "DEMO") throw new Error("Demo is read-only.");
    const revision = (database as Database & {__revision?:number}).__revision;
    if (typeof revision !== "number") throw new Error("Database revision missing. Refusing unsafe write.");
    // Invalidate before any write, including failed/ambiguous commits and CAS retries.
    context.workspaceRead = undefined;
    const updated = await accountRPC<boolean>(context.actor === "cloud" ? "hb_cloud_write_state" : "hb_write_state", { p_session:context.sessionId,p_digest:context.sessionDigest,expected_revision:revision,new_data:database });
    if (updated !== true) throw new StateConflictError();
  }

  async getDeletionPlan(objectType: string, objectId: string) {
    const plan = deletionPlan(await this.readDatabase() as unknown as Record<string, unknown>, objectType, objectId);
    return { digest: plan.digest, counts: plan.counts };
  }

  async deleteContent(objectType: string, objectId: string, expectedDigest: string) {
    const database = await this.readDatabase();
    const state = database as unknown as Record<string, Array<{ id: string }>>;
    const plan = deletionPlan(state, objectType, objectId);
    if (plan.digest !== expectedDigest) throw new Error("Deletion scope changed. Request a new approval before deleting.");
    for (const memory of database.memories.filter(m => plan.ids.has(m.id))) addMemoryExclusion(database.settings,memory,new Date().toISOString());
    for (const name of Object.values(CONTENT_COLLECTIONS)) state[name] = state[name].filter(record => !plan.ids.has(record.id));
    await this.writeDatabase(database);
    return plan.counts;
  }

  private replaceById<T extends { id: string }>(
    collection: T[],
    value: T,
    label: string
  ): void {
    const index = collection.findIndex(
      (item) => item.id === value.id
    );

    if (index === -1) {
      throw new Error(
        `${label} "${value.id}" was not found.`
      );
    }

    collection[index] = value;
  }

  // ─────────────────────────────────────────────
  // Goals
  // ─────────────────────────────────────────────

  async createGoal(goal: Goal): Promise<Goal> {
    const database = await this.readDatabase();

    database.goals.push(goal);

    await this.writeDatabase(database);

    return goal;
  }

  async getGoal(
    id: string
  ): Promise<Goal | null> {
    const database = await this.readDatabase();

    return (
      database.goals.find(
        (goal) => goal.id === id
      ) ?? null
    );
  }

  async listGoals(): Promise<Goal[]> {
    const database = await this.readDatabase();

    return [...database.goals];
  }

  async updateGoal(goal: Goal): Promise<Goal> {
    const database = await this.readDatabase();

    this.replaceById(
      database.goals,
      goal,
      "Goal"
    );

    await this.writeDatabase(database);

    return goal;
  }

  // ─────────────────────────────────────────────
  // Mini-goals
  // ─────────────────────────────────────────────

  async createMiniGoal(
    miniGoal: MiniGoal
  ): Promise<MiniGoal> {
    const database = await this.readDatabase();

    database.miniGoals.push(miniGoal);

    await this.writeDatabase(database);

    return miniGoal;
  }

  async getMiniGoal(
    id: string
  ): Promise<MiniGoal | null> {
    const database = await this.readDatabase();

    return (
      database.miniGoals.find(
        (miniGoal) => miniGoal.id === id
      ) ?? null
    );
  }

  async listMiniGoalsByGoal(
    goalId: string
  ): Promise<MiniGoal[]> {
    const database = await this.readDatabase();

    return database.miniGoals.filter(
      (miniGoal) =>
        miniGoal.goalId === goalId
    );
  }

  async updateMiniGoal(
    miniGoal: MiniGoal
  ): Promise<MiniGoal> {
    const database = await this.readDatabase();

    this.replaceById(
      database.miniGoals,
      miniGoal,
      "Mini-goal"
    );

    await this.writeDatabase(database);

    return miniGoal;
  }

  // ─────────────────────────────────────────────
  // Tasks
  // ─────────────────────────────────────────────

  async createTask(task: Task): Promise<Task> {
    const database = await this.readDatabase();

    database.tasks.push(task);

    await this.writeDatabase(database);

    return task;
  }

  async getTask(
    id: string
  ): Promise<Task | null> {
    const database = await this.readDatabase();

    return (
      database.tasks.find(
        (task) => task.id === id
      ) ?? null
    );
  }

  async updateTask(task: Task): Promise<Task> {
    const database = await this.readDatabase();

    this.replaceById(
      database.tasks,
      task,
      "Task"
    );

    await this.writeDatabase(database);

    return task;
  }

  async listTasksByMiniGoal(
    miniGoalId: string
  ): Promise<Task[]> {
    const database = await this.readDatabase();

    return database.tasks.filter(
      (task) =>
        task.miniGoalId === miniGoalId
    );
  }

  async listTasksByGoal(
    goalId: string
  ): Promise<Task[]> {
    const database = await this.readDatabase();

    const miniGoalIds = new Set(
      database.miniGoals
        .filter(
          (miniGoal) =>
            miniGoal.goalId === goalId
        )
        .map((miniGoal) => miniGoal.id)
    );

    return database.tasks.filter((task) =>
      miniGoalIds.has(task.miniGoalId)
    );
  }

  // ─────────────────────────────────────────────
  // Proof
  // ─────────────────────────────────────────────

  async createProof(
    proof: Proof
  ): Promise<Proof> {
    const database = await this.readDatabase();

    database.proofs.push(proof);

    await this.writeDatabase(database);

    return proof;
  }

  async getProof(
    id: string
  ): Promise<Proof | null> {
    const database = await this.readDatabase();

    return (
      database.proofs.find(
        (proof) => proof.id === id
      ) ?? null
    );
  }

  async listProofByTask(
    taskId: string
  ): Promise<Proof[]> {
    const database = await this.readDatabase();

    return database.proofs.filter(
      (proof) => proof.taskId === taskId
    );
  }

  async updateProof(
    proof: Proof
  ): Promise<Proof> {
    const database = await this.readDatabase();

    this.replaceById(
      database.proofs,
      proof,
      "Proof"
    );

    await this.writeDatabase(database);

    return proof;
  }

  async deleteProof(id: string): Promise<void> {
    const database = await this.readDatabase();

    database.proofs =
      database.proofs.filter(
        (proof) => proof.id !== id
      );

    await this.writeDatabase(database);
  }

  // ─────────────────────────────────────────────
  // Activities
  // ─────────────────────────────────────────────

  async createActivity(
    activity: Activity
  ): Promise<Activity> {
    const database = await this.readDatabase();

    database.activities.push(activity);

    await this.writeDatabase(database);

    return activity;
  }

  async getActivity(
    id: string
  ): Promise<Activity | null> {
    const database = await this.readDatabase();

    return (
      database.activities.find(
        (activity) => activity.id === id
      ) ?? null
    );
  }

  async listActivitiesByGoal(
    goalId: string
  ): Promise<Activity[]> {
    const database = await this.readDatabase();

    return database.activities.filter(
      (activity) =>
        activity.goalId === goalId
    );
  }

  async listActivitiesByTask(
    taskId: string
  ): Promise<Activity[]> {
    const database = await this.readDatabase();

    return database.activities.filter(
      (activity) =>
        activity.taskId === taskId
    );
  }

  async updateActivity(
    activity: Activity
  ): Promise<Activity> {
    const database = await this.readDatabase();

    this.replaceById(
      database.activities,
      activity,
      "Activity"
    );

    await this.writeDatabase(database);

    return activity;
  }

  // ─────────────────────────────────────────────
  // Commitments
  // ─────────────────────────────────────────────

  async createCommitment(
    commitment: Commitment
  ): Promise<Commitment> {
    const database = await this.readDatabase();

    database.commitments.push(commitment);

    await this.writeDatabase(database);

    return commitment;
  }

  async getCommitment(
    id: string
  ): Promise<Commitment | null> {
    const database = await this.readDatabase();

    return (
      database.commitments.find(
        (commitment) =>
          commitment.id === id
      ) ?? null
    );
  }

  async listCommitmentsByGoal(
    goalId: string
  ): Promise<Commitment[]> {
    const database = await this.readDatabase();

    return database.commitments.filter(
      (commitment) =>
        commitment.goalId === goalId
    );
  }

  async listCommitmentsByTask(
    taskId: string
  ): Promise<Commitment[]> {
    const database = await this.readDatabase();

    return database.commitments.filter(
      (commitment) =>
        commitment.taskId === taskId
    );
  }

  async updateCommitment(
    commitment: Commitment
  ): Promise<Commitment> {
    const database = await this.readDatabase();

    this.replaceById(
      database.commitments,
      commitment,
      "Commitment"
    );

    await this.writeDatabase(database);

    return commitment;
  }

  // ─────────────────────────────────────────────
  // Ideas
  // ─────────────────────────────────────────────

  async createIdea(idea: Idea): Promise<Idea> {
    const database = await this.readDatabase();

    database.ideas.push(idea);

    await this.writeDatabase(database);

    return idea;
  }

  async getIdea(
    id: string
  ): Promise<Idea | null> {
    const database = await this.readDatabase();

    return (
      database.ideas.find(
        (idea) => idea.id === id
      ) ?? null
    );
  }

  async listIdeas(): Promise<Idea[]> {
    const database = await this.readDatabase();

    return [...database.ideas];
  }

  async updateIdea(idea: Idea): Promise<Idea> {
    const database = await this.readDatabase();

    this.replaceById(
      database.ideas,
      idea,
      "Idea"
    );

    await this.writeDatabase(database);

    return idea;
  }

  // ─────────────────────────────────────────────
  // Inbox
  // ─────────────────────────────────────────────

  async createInboxItem(
    item: InboxItem
  ): Promise<InboxItem> {
    const database = await this.readDatabase();

    database.inboxItems.push(item);

    await this.writeDatabase(database);

    return item;
  }

  async getInboxItem(
    id: string
  ): Promise<InboxItem | null> {
    const database = await this.readDatabase();

    return (
      database.inboxItems.find(
        (item) => item.id === id
      ) ?? null
    );
  }

  async listInboxItems(): Promise<InboxItem[]> {
    const database = await this.readDatabase();

    return [...database.inboxItems];
  }

  async updateInboxItem(
    item: InboxItem
  ): Promise<InboxItem> {
    const database = await this.readDatabase();

    this.replaceById(
      database.inboxItems,
      item,
      "Inbox item"
    );

    await this.writeDatabase(database);

    return item;
  }

  // ─────────────────────────────────────────────
  // Research projects
  // ─────────────────────────────────────────────

  async createResearchProject(
    research: ResearchProject
  ): Promise<ResearchProject> {
    const database = await this.readDatabase();

    database.researchProjects.push(
      research
    );

    await this.writeDatabase(database);

    return research;
  }

  async getResearchProject(
    id: string
  ): Promise<ResearchProject | null> {
    const database = await this.readDatabase();

    return (
      database.researchProjects.find(
        (research) => research.id === id
      ) ?? null
    );
  }

  async listResearchProjects(): Promise<
    ResearchProject[]
  > {
    const database = await this.readDatabase();

    return [...database.researchProjects];
  }

  async listResearchProjectsByGoal(
    goalId: string
  ): Promise<ResearchProject[]> {
    const database = await this.readDatabase();

    return database.researchProjects.filter(
      (research) =>
        research.goalId === goalId
    );
  }

  async updateResearchProject(
    research: ResearchProject
  ): Promise<ResearchProject> {
    const database = await this.readDatabase();

    this.replaceById(
      database.researchProjects,
      research,
      "Research project"
    );

    await this.writeDatabase(database);

    return research;
  }

  // ─────────────────────────────────────────────
  // Research findings
  // ─────────────────────────────────────────────

  async createResearchFinding(
    finding: ResearchFinding
  ): Promise<ResearchFinding> {
    const database = await this.readDatabase();

    database.researchFindings.push(
      finding
    );

    await this.writeDatabase(database);

    return finding;
  }

  async getResearchFinding(
    id: string
  ): Promise<ResearchFinding | null> {
    const database = await this.readDatabase();

    return (
      database.researchFindings.find(
        (finding) => finding.id === id
      ) ?? null
    );
  }

  async listResearchFindings(
    researchId: string
  ): Promise<ResearchFinding[]> {
    const database = await this.readDatabase();

    return database.researchFindings.filter(
      (finding) =>
        finding.researchId === researchId
    );
  }

  async updateResearchFinding(
    finding: ResearchFinding
  ): Promise<ResearchFinding> {
    const database = await this.readDatabase();

    this.replaceById(
      database.researchFindings,
      finding,
      "Research finding"
    );

    await this.writeDatabase(database);

    return finding;
  }

  // ─────────────────────────────────────────────
  // Research sources
  // ─────────────────────────────────────────────

  async createResearchSource(
    source: ResearchSource
  ): Promise<ResearchSource> {
    const database = await this.readDatabase();

    database.researchSources.push(source);

    await this.writeDatabase(database);

    return source;
  }

  async getResearchSource(
    id: string
  ): Promise<ResearchSource | null> {
    const database = await this.readDatabase();

    return (
      database.researchSources.find(
        (source) => source.id === id
      ) ?? null
    );
  }

  async listResearchSources(
    researchId: string
  ): Promise<ResearchSource[]> {
    const database = await this.readDatabase();

    return database.researchSources.filter(
      (source) =>
        source.researchId === researchId
    );
  }

  async updateResearchSource(
    source: ResearchSource
  ): Promise<ResearchSource> {
    const database = await this.readDatabase();

    this.replaceById(
      database.researchSources,
      source,
      "Research source"
    );

    await this.writeDatabase(database);

    return source;
  }

  // ─────────────────────────────────────────────
  // Decisions
  // ─────────────────────────────────────────────

  async createDecision(
    decision: Decision
  ): Promise<Decision> {
    const database = await this.readDatabase();

    database.decisions.push(decision);

    await this.writeDatabase(database);

    return decision;
  }

  async getDecision(
    id: string
  ): Promise<Decision | null> {
    const database = await this.readDatabase();

    return (
      database.decisions.find(
        (decision) => decision.id === id
      ) ?? null
    );
  }

  async listDecisions(): Promise<Decision[]> {
    const database = await this.readDatabase();

    return [...database.decisions];
  }

  async updateDecision(
    decision: Decision
  ): Promise<Decision> {
    const database = await this.readDatabase();

    this.replaceById(
      database.decisions,
      decision,
      "Decision"
    );

    await this.writeDatabase(database);

    return decision;
  }

  // ─────────────────────────────────────────────
  // AI Memory
  // ─────────────────────────────────────────────

  async createMemory(
    memory: AIMemory
  ): Promise<AIMemory> {
    const database = await this.readDatabase();
    if (memoryExcluded(memory, exclusionsFrom(database.settings)) && !memory.neverLearn) throw new MemoryPolicyError("This memory is excluded. Review its Never Learn control before retaining it again.");
    const prior = database.memories.find(m => memoryKey(m) === memoryKey(memory) || m.scope === memory.scope && m.goalId === memory.goalId && memoryValue(m.content) === memoryValue(memory.content));
    if (!prior && database.memories.some(m=>m.knowledge?.history.some(h=>memoryKey({...m,title:h.title})===memoryKey(memory)))) throw new MemoryPolicyError("This subject has a corrected memory. Review that record instead of recreating its old value.");
    if (prior) {
      if (prior.neverLearn) throw new MemoryPolicyError("This memory is marked Never Learn.");
      if (memoryValue(prior.content) === memoryValue(memory.content)) return prior;
      throw new MemoryPolicyError("A memory with this subject already exists. Correct that memory instead of creating a conflicting copy.");
    }
    memory = versionMemory(memory,undefined,{...memoryOrigin(),kind:memoryOrigin()?.kind || "unknown",observedAt:new Date().toISOString()});
    if (memory.neverLearn) addMemoryExclusion(database.settings,memory,new Date().toISOString());
    database.memories.push(memory);

    await this.writeDatabase(database);

    return memory;
  }

  async getMemory(
    id: string
  ): Promise<AIMemory | null> {
    const database = await this.readDatabase();

    return (
      database.memories.find(
        (memory) => memory.id === id
      ) ?? null
    );
  }

  async listMemories(): Promise<AIMemory[]> {
    const database = await this.readDatabase();

    return [...database.memories];
  }

  async listMemoriesByGoal(
    goalId: string
  ): Promise<AIMemory[]> {
    const database = await this.readDatabase();

    return database.memories.filter(
      (memory) =>
        memory.scope === "goal" &&
        memory.goalId === goalId
    );
  }

  async updateMemory(
    memory: AIMemory
  ): Promise<AIMemory> {
    const database = await this.readDatabase();
    const previous = database.memories.find(m=>m.id===memory.id);
    if (!previous) throw new MemoryPolicyError("Memory not found.");
    if (database.memories.some(m=>m.id!==memory.id && memoryKey(m)===memoryKey(memory))) throw new MemoryPolicyError("Another memory already uses this subject. Review the conflict before renaming.");
    // Re-enabling a retained memory is explicit. Deleted-memory exclusions have no restoration path here.
    if (previous.neverLearn && memory.neverLearn === false) {
      if (memoryOrigin()?.kind !== "manual") throw new MemoryPolicyError("Only an explicit memory control can re-enable an excluded memory.");
      const excluded = exclusionsFrom(database.settings).filter(e=>e.memoryId!==previous.id);
      if (memoryExcluded({...memory,neverLearn:false},excluded)) throw new MemoryPolicyError("Another exclusion still applies to this memory. Review that exclusion before restoring it.");
      const setting = database.settings.find(s=>s.key==="private.memory.exclusions.v1");
      if (setting) setting.value=JSON.stringify(excluded);
    } else if (!memory.neverLearn && memoryExcluded(memory,exclusionsFrom(database.settings))) throw new MemoryPolicyError("This memory is excluded from learning.");
    memory = versionMemory(memory,previous,{...memoryOrigin(),kind:memoryOrigin()?.kind || "unknown",observedAt:new Date().toISOString()});
    if (memory.neverLearn) addMemoryExclusion(database.settings,memory,new Date().toISOString());
    this.replaceById(
      database.memories,
      memory,
      "AI memory"
    );

    await this.writeDatabase(database);

    return memory;
  }

  // ─────────────────────────────────────────────
  // Pattern Lab
  // ─────────────────────────────────────────────

  async createPattern(
    pattern: Pattern
  ): Promise<Pattern> {
    const database = await this.readDatabase();

    database.patterns.push(pattern);

    await this.writeDatabase(database);

    return pattern;
  }

  async getPattern(
    id: string
  ): Promise<Pattern | null> {
    const database = await this.readDatabase();

    return (
      database.patterns.find(
        (pattern) => pattern.id === id
      ) ?? null
    );
  }

  async listPatterns(): Promise<Pattern[]> {
    const database = await this.readDatabase();

    return [...database.patterns];
  }

  async updatePattern(
    pattern: Pattern
  ): Promise<Pattern> {
    const database = await this.readDatabase();

    this.replaceById(
      database.patterns,
      pattern,
      "Pattern"
    );

    await this.writeDatabase(database);

    return pattern;
  }

  async createExperiment(
    experiment: Experiment
  ): Promise<Experiment> {
    const database = await this.readDatabase();

    database.experiments.push(experiment);

    await this.writeDatabase(database);

    return experiment;
  }

  async getExperiment(
    id: string
  ): Promise<Experiment | null> {
    const database = await this.readDatabase();

    return (
      database.experiments.find(
        (experiment) =>
          experiment.id === id
      ) ?? null
    );
  }

  async listExperiments(): Promise<
    Experiment[]
  > {
    const database = await this.readDatabase();

    return [...database.experiments];
  }

  async updateExperiment(
    experiment: Experiment
  ): Promise<Experiment> {
    const database = await this.readDatabase();

    this.replaceById(
      database.experiments,
      experiment,
      "Experiment"
    );

    await this.writeDatabase(database);

    return experiment;
  }

  // ─────────────────────────────────────────────
  // Approvals
  // ─────────────────────────────────────────────

  async createApproval(
    approval: ApprovalRequest
  ): Promise<ApprovalRequest> {
    const database = await this.readDatabase();

    database.approvals.push(approval);

    await this.writeDatabase(database);

    return approval;
  }

  async getApproval(
    id: string
  ): Promise<ApprovalRequest | null> {
    const database = await this.readDatabase();

    return (
      database.approvals.find(
        (approval) => approval.id === id
      ) ?? null
    );
  }

  async listApprovals(): Promise<
    ApprovalRequest[]
  > {
    const database = await this.readDatabase();

    return [...database.approvals];
  }

  async updateApproval(
    approval: ApprovalRequest
  ): Promise<ApprovalRequest> {
    const database = await this.readDatabase();

    this.replaceById(
      database.approvals,
      approval,
      "Approval"
    );

    await this.writeDatabase(database);

    return approval;
  }

  // ─────────────────────────────────────────────
  // Overrides / Lifelines
  // ─────────────────────────────────────────────

  async createOverride(
    override: Override
  ): Promise<Override> {
    const database = await this.readDatabase();

    database.overrides.push(override);

    await this.writeDatabase(database);

    return override;
  }

  async getOverride(
    id: string
  ): Promise<Override | null> {
    const database = await this.readDatabase();

    return (
      database.overrides.find(
        (override) => override.id === id
      ) ?? null
    );
  }

  async listOverrides(): Promise<Override[]> {
    const database = await this.readDatabase();

    return [...database.overrides];
  }

  async updateOverride(
    override: Override
  ): Promise<Override> {
    const database = await this.readDatabase();

    this.replaceById(
      database.overrides,
      override,
      "Override"
    );

    await this.writeDatabase(database);

    return override;
  }

  // ─────────────────────────────────────────────
  // Notifications
  // ─────────────────────────────────────────────

  async createNotification(
    notification: Notification
  ): Promise<Notification> {
    const database = await this.readDatabase();

    database.notifications.push(
      notification
    );

    await this.writeDatabase(database);

    return notification;
  }

  async getNotification(
    id: string
  ): Promise<Notification | null> {
    const database = await this.readDatabase();

    return (
      database.notifications.find(
        (notification) =>
          notification.id === id
      ) ?? null
    );
  }

  async listNotifications(): Promise<
    Notification[]
  > {
    const database = await this.readDatabase();

    return [...database.notifications];
  }

  async updateNotification(
    notification: Notification
  ): Promise<Notification> {
    const database = await this.readDatabase();

    this.replaceById(
      database.notifications,
      notification,
      "Notification"
    );

    await this.writeDatabase(database);

    return notification;
  }

  // ─────────────────────────────────────────────
  // Interventions
  // ─────────────────────────────────────────────

  async createIntervention(
    intervention: Intervention
  ): Promise<Intervention> {
    const database = await this.readDatabase();

    database.interventions.push(
      intervention
    );

    await this.writeDatabase(database);

    return intervention;
  }

  async getIntervention(
    id: string
  ): Promise<Intervention | null> {
    const database = await this.readDatabase();

    return (
      database.interventions.find(
        (intervention) =>
          intervention.id === id
      ) ?? null
    );
  }

  async listInterventions(): Promise<
    Intervention[]
  > {
    const database = await this.readDatabase();

    return [...database.interventions];
  }

  async updateIntervention(
    intervention: Intervention
  ): Promise<Intervention> {
    const database = await this.readDatabase();

    this.replaceById(
      database.interventions,
      intervention,
      "Intervention"
    );

    await this.writeDatabase(database);

    return intervention;
  }

  // ─────────────────────────────────────────────
  // Accountability history
  // ─────────────────────────────────────────────

  async createGoalHealthSnapshot(
    snapshot: GoalHealthSnapshot
  ): Promise<GoalHealthSnapshot> {
    const database = await this.readDatabase();

    database.goalHealthSnapshots.push(
      snapshot
    );

    await this.writeDatabase(database);

    return snapshot;
  }

  async getGoalHealthSnapshot(
    id: string
  ): Promise<GoalHealthSnapshot | null> {
    const database = await this.readDatabase();

    return (
      database.goalHealthSnapshots.find(
        (snapshot) => snapshot.id === id
      ) ?? null
    );
  }

  async listGoalHealthSnapshots(
    goalId: string
  ): Promise<GoalHealthSnapshot[]> {
    const database = await this.readDatabase();

    return database.goalHealthSnapshots.filter(
      (snapshot) =>
        snapshot.goalId === goalId
    );
  }

  // ─────────────────────────────────────────────
  // Security
  // ─────────────────────────────────────────────

  async createSecurityEvent(
    event: SecurityEvent
  ): Promise<SecurityEvent> {
    const database = await this.readDatabase();

    database.securityEvents.push(event);

    await this.writeDatabase(database);

    return event;
  }

  async listSecurityEvents(): Promise<
    SecurityEvent[]
  > {
    const database = await this.readDatabase();

    return [...database.securityEvents];
  }

  async createAuditEvent(
    event: AuditEvent
  ): Promise<AuditEvent> {
    const database = await this.readDatabase();

    database.auditEvents.push(event);

    await this.writeDatabase(database);

    return event;
  }

  async listAuditEvents(): Promise<
    AuditEvent[]
  > {
    const database = await this.readDatabase();

    return [...database.auditEvents];
  }

  // ─────────────────────────────────────────────
  // Recovery
  // ─────────────────────────────────────────────

  async createRecoveryRecord(
    record: RecoveryRecord
  ): Promise<RecoveryRecord> {
    const database = await this.readDatabase();

    database.recoveryRecords.push(record);

    await this.writeDatabase(database);

    return record;
  }

  async getRecoveryRecord(
    id: string
  ): Promise<RecoveryRecord | null> {
    const database = await this.readDatabase();

    return (
      database.recoveryRecords.find(
        (record) => record.id === id
      ) ?? null
    );
  }

  async listRecoveryRecords(): Promise<
    RecoveryRecord[]
  > {
    const database = await this.readDatabase();

    return [...database.recoveryRecords];
  }

  async updateRecoveryRecord(
    record: RecoveryRecord
  ): Promise<RecoveryRecord> {
    const database = await this.readDatabase();

    this.replaceById(
      database.recoveryRecords,
      record,
      "Recovery record"
    );

    await this.writeDatabase(database);

    return record;
  }

  // ─────────────────────────────────────────────
  // System settings
  // ─────────────────────────────────────────────

  async getSetting(
    key: string
  ): Promise<SystemSetting | null> {
    const database = await this.readDatabase();

    return (
      database.settings.find(
        (setting) => setting.key === key
      ) ?? null
    );
  }

  async setSetting(
    setting: SystemSetting
  ): Promise<SystemSetting> {
    const database = await this.readDatabase();

    const index =
      database.settings.findIndex(
        (existingSetting) =>
          existingSetting.key === setting.key
      );

    if (index === -1) {
      database.settings.push(setting);
    } else {
      database.settings[index] = setting;
    }

    await this.writeDatabase(database);

    return setting;
  }

  async listSettings(): Promise<
    SystemSetting[]
  > {
    const database = await this.readDatabase();

    return [...database.settings];
  }
}

export const repository =
  new JsonFileRepository();
