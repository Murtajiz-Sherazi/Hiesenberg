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
} from "./entities";

export interface HeisenbergRepository {
  /** Execute a pure application operation against one snapshot, atomically. */
  runTransaction?<T>(operation: () => Promise<T>, savepoint?: boolean): Promise<T>;
  // ─────────────────────────────────────────────
  // Goals
  // ─────────────────────────────────────────────

  createGoal(goal: Goal): Promise<Goal>;
  getGoal(id: string): Promise<Goal | null>;
  listGoals(): Promise<Goal[]>;
  updateGoal(goal: Goal): Promise<Goal>;

  // ─────────────────────────────────────────────
  // Mini-goals
  // ─────────────────────────────────────────────

  createMiniGoal(miniGoal: MiniGoal): Promise<MiniGoal>;
  getMiniGoal(id: string): Promise<MiniGoal | null>;
  listMiniGoalsByGoal(goalId: string): Promise<MiniGoal[]>;
  updateMiniGoal(miniGoal: MiniGoal): Promise<MiniGoal>;

  // ─────────────────────────────────────────────
  // Tasks
  // ─────────────────────────────────────────────

  createTask(task: Task): Promise<Task>;
  getTask(id: string): Promise<Task | null>;
  updateTask(task: Task): Promise<Task>;
  listTasksByMiniGoal(miniGoalId: string): Promise<Task[]>;
  listTasksByGoal(goalId: string): Promise<Task[]>;

  // ─────────────────────────────────────────────
  // Proof
  // ─────────────────────────────────────────────

  createProof(proof: Proof): Promise<Proof>;
  getProof(id: string): Promise<Proof | null>;
  listProofByTask(taskId: string): Promise<Proof[]>;
  updateProof(proof: Proof): Promise<Proof>;
  deleteProof(id: string): Promise<void>;

  // ─────────────────────────────────────────────
  // Activities
  // ─────────────────────────────────────────────

  createActivity(activity: Activity): Promise<Activity>;
  getActivity(id: string): Promise<Activity | null>;
  listActivitiesByGoal(goalId: string): Promise<Activity[]>;
  listActivitiesByTask(taskId: string): Promise<Activity[]>;
  updateActivity(activity: Activity): Promise<Activity>;

  // ─────────────────────────────────────────────
  // Commitments
  // ─────────────────────────────────────────────

  createCommitment(commitment: Commitment): Promise<Commitment>;
  getCommitment(id: string): Promise<Commitment | null>;
  listCommitmentsByGoal(goalId: string): Promise<Commitment[]>;
  listCommitmentsByTask(taskId: string): Promise<Commitment[]>;
  updateCommitment(commitment: Commitment): Promise<Commitment>;

  // ─────────────────────────────────────────────
  // Ideas
  // ─────────────────────────────────────────────

  createIdea(idea: Idea): Promise<Idea>;
  getIdea(id: string): Promise<Idea | null>;
  listIdeas(): Promise<Idea[]>;
  updateIdea(idea: Idea): Promise<Idea>;

  // ─────────────────────────────────────────────
  // Inbox
  // ─────────────────────────────────────────────

  createInboxItem(item: InboxItem): Promise<InboxItem>;
  getInboxItem(id: string): Promise<InboxItem | null>;
  listInboxItems(): Promise<InboxItem[]>;
  updateInboxItem(item: InboxItem): Promise<InboxItem>;

  // ─────────────────────────────────────────────
  // Research / R&D
  // ─────────────────────────────────────────────

  createResearchProject(
    research: ResearchProject
  ): Promise<ResearchProject>;

  getResearchProject(
    id: string
  ): Promise<ResearchProject | null>;

  listResearchProjects(): Promise<ResearchProject[]>;

  listResearchProjectsByGoal(
    goalId: string
  ): Promise<ResearchProject[]>;

  updateResearchProject(
    research: ResearchProject
  ): Promise<ResearchProject>;

  createResearchFinding(
    finding: ResearchFinding
  ): Promise<ResearchFinding>;

  getResearchFinding(
    id: string
  ): Promise<ResearchFinding | null>;

  listResearchFindings(
    researchId: string
  ): Promise<ResearchFinding[]>;

  updateResearchFinding(
    finding: ResearchFinding
  ): Promise<ResearchFinding>;

  createResearchSource(
    source: ResearchSource
  ): Promise<ResearchSource>;

  getResearchSource(
    id: string
  ): Promise<ResearchSource | null>;

  listResearchSources(
    researchId: string
  ): Promise<ResearchSource[]>;

  updateResearchSource(
    source: ResearchSource
  ): Promise<ResearchSource>;

  // ─────────────────────────────────────────────
  // Decisions
  // ─────────────────────────────────────────────

  createDecision(decision: Decision): Promise<Decision>;
  getDecision(id: string): Promise<Decision | null>;
  listDecisions(): Promise<Decision[]>;
  updateDecision(decision: Decision): Promise<Decision>;

  // ─────────────────────────────────────────────
  // AI Memory
  // ─────────────────────────────────────────────

  createMemory(memory: AIMemory): Promise<AIMemory>;
  getMemory(id: string): Promise<AIMemory | null>;
  listMemories(): Promise<AIMemory[]>;
  listMemoriesByGoal(goalId: string): Promise<AIMemory[]>;
  updateMemory(memory: AIMemory): Promise<AIMemory>;

  // ─────────────────────────────────────────────
  // Pattern Lab
  // ─────────────────────────────────────────────

  createPattern(pattern: Pattern): Promise<Pattern>;
  getPattern(id: string): Promise<Pattern | null>;
  listPatterns(): Promise<Pattern[]>;
  updatePattern(pattern: Pattern): Promise<Pattern>;

  createExperiment(
    experiment: Experiment
  ): Promise<Experiment>;

  getExperiment(
    id: string
  ): Promise<Experiment | null>;

  listExperiments(): Promise<Experiment[]>;

  updateExperiment(
    experiment: Experiment
  ): Promise<Experiment>;

  // ─────────────────────────────────────────────
  // Approvals
  // ─────────────────────────────────────────────

  createApproval(
    approval: ApprovalRequest
  ): Promise<ApprovalRequest>;

  getApproval(
    id: string
  ): Promise<ApprovalRequest | null>;

  listApprovals(): Promise<ApprovalRequest[]>;

  updateApproval(
    approval: ApprovalRequest
  ): Promise<ApprovalRequest>;

  // ─────────────────────────────────────────────
  // Overrides / Lifelines
  // ─────────────────────────────────────────────

  createOverride(override: Override): Promise<Override>;
  getOverride(id: string): Promise<Override | null>;
  listOverrides(): Promise<Override[]>;
  updateOverride(override: Override): Promise<Override>;

  // ─────────────────────────────────────────────
  // Notifications
  // ─────────────────────────────────────────────

  createNotification(
    notification: Notification
  ): Promise<Notification>;

  getNotification(
    id: string
  ): Promise<Notification | null>;

  listNotifications(): Promise<Notification[]>;

  updateNotification(
    notification: Notification
  ): Promise<Notification>;

  // ─────────────────────────────────────────────
  // Interventions
  // ─────────────────────────────────────────────

  createIntervention(
    intervention: Intervention
  ): Promise<Intervention>;

  getIntervention(
    id: string
  ): Promise<Intervention | null>;

  listInterventions(): Promise<Intervention[]>;

  updateIntervention(
    intervention: Intervention
  ): Promise<Intervention>;

  // ─────────────────────────────────────────────
  // Accountability history
  // ─────────────────────────────────────────────

  createGoalHealthSnapshot(
    snapshot: GoalHealthSnapshot
  ): Promise<GoalHealthSnapshot>;

  getGoalHealthSnapshot(
    id: string
  ): Promise<GoalHealthSnapshot | null>;

  listGoalHealthSnapshots(
    goalId: string
  ): Promise<GoalHealthSnapshot[]>;

  // ─────────────────────────────────────────────
  // Security
  // ─────────────────────────────────────────────

  createSecurityEvent(
    event: SecurityEvent
  ): Promise<SecurityEvent>;

  listSecurityEvents(): Promise<SecurityEvent[]>;

  createAuditEvent(
    event: AuditEvent
  ): Promise<AuditEvent>;

  listAuditEvents(): Promise<AuditEvent[]>;

  // ─────────────────────────────────────────────
  // Recovery
  // ─────────────────────────────────────────────

  createRecoveryRecord(
    record: RecoveryRecord
  ): Promise<RecoveryRecord>;

  getRecoveryRecord(
    id: string
  ): Promise<RecoveryRecord | null>;

  listRecoveryRecords(): Promise<RecoveryRecord[]>;

  updateRecoveryRecord(
    record: RecoveryRecord
  ): Promise<RecoveryRecord>;

  // ─────────────────────────────────────────────
  // System settings
  // ─────────────────────────────────────────────

  getSetting(key: string): Promise<SystemSetting | null>;

  setSetting(setting: SystemSetting): Promise<SystemSetting>;

  listSettings(): Promise<SystemSetting[]>;
}
