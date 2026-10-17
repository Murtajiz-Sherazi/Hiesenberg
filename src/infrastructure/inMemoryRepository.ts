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

export class InMemoryRepository implements HeisenbergRepository {
  private goals: Goal[] = [];
  private miniGoals: MiniGoal[] = [];
  private tasks: Task[] = [];

  private proofs: Proof[] = [];
  private activities: Activity[] = [];
  private commitments: Commitment[] = [];

  private ideas: Idea[] = [];
  private inboxItems: InboxItem[] = [];

  private researchProjects: ResearchProject[] = [];
  private researchFindings: ResearchFinding[] = [];
  private researchSources: ResearchSource[] = [];

  private decisions: Decision[] = [];

  private memories: AIMemory[] = [];
  private patterns: Pattern[] = [];
  private experiments: Experiment[] = [];

  private approvals: ApprovalRequest[] = [];
  private overrides: Override[] = [];

  private notifications: Notification[] = [];
  private interventions: Intervention[] = [];

  private goalHealthSnapshots: GoalHealthSnapshot[] = [];

  private securityEvents: SecurityEvent[] = [];
  private auditEvents: AuditEvent[] = [];

  private recoveryRecords: RecoveryRecord[] = [];

  private settings: SystemSetting[] = [];

  // ─────────────────────────────────────────────
  // Goals
  // ─────────────────────────────────────────────

  async createGoal(goal: Goal): Promise<Goal> {
    this.goals.push(goal);
    return goal;
  }

  async getGoal(id: string): Promise<Goal | null> {
    return this.goals.find((goal) => goal.id === id) ?? null;
  }

  async listGoals(): Promise<Goal[]> {
    return [...this.goals];
  }

  async updateGoal(goal: Goal): Promise<Goal> {
    const index = this.goals.findIndex(
      (existingGoal) => existingGoal.id === goal.id
    );

    if (index === -1) {
      throw new Error(`Goal "${goal.id}" was not found.`);
    }

    this.goals[index] = goal;
    return goal;
  }

  // ─────────────────────────────────────────────
  // Mini-goals
  // ─────────────────────────────────────────────

  async createMiniGoal(miniGoal: MiniGoal): Promise<MiniGoal> {
    this.miniGoals.push(miniGoal);
    return miniGoal;
  }

  async getMiniGoal(id: string): Promise<MiniGoal | null> {
    return (
      this.miniGoals.find(
        (miniGoal) => miniGoal.id === id
      ) ?? null
    );
  }

  async listMiniGoalsByGoal(
    goalId: string
  ): Promise<MiniGoal[]> {
    return this.miniGoals.filter(
      (miniGoal) => miniGoal.goalId === goalId
    );
  }

  async updateMiniGoal(
    miniGoal: MiniGoal
  ): Promise<MiniGoal> {
    const index = this.miniGoals.findIndex(
      (existingMiniGoal) =>
        existingMiniGoal.id === miniGoal.id
    );

    if (index === -1) {
      throw new Error(
        `Mini-goal "${miniGoal.id}" was not found.`
      );
    }

    this.miniGoals[index] = miniGoal;
    return miniGoal;
  }

  // ─────────────────────────────────────────────
  // Tasks
  // ─────────────────────────────────────────────

  async createTask(task: Task): Promise<Task> {
    this.tasks.push(task);
    return task;
  }

  async getTask(id: string): Promise<Task | null> {
    return this.tasks.find((task) => task.id === id) ?? null;
  }

  async updateTask(task: Task): Promise<Task> {
    const index = this.tasks.findIndex(
      (existingTask) => existingTask.id === task.id
    );

    if (index === -1) {
      throw new Error(`Task "${task.id}" was not found.`);
    }

    this.tasks[index] = task;
    return task;
  }

  async listTasksByMiniGoal(
    miniGoalId: string
  ): Promise<Task[]> {
    return this.tasks.filter(
      (task) => task.miniGoalId === miniGoalId
    );
  }

  async listTasksByGoal(
    goalId: string
  ): Promise<Task[]> {
    const goalMiniGoalIds = new Set(
      this.miniGoals
        .filter(
          (miniGoal) => miniGoal.goalId === goalId
        )
        .map((miniGoal) => miniGoal.id)
    );

    return this.tasks.filter((task) =>
      goalMiniGoalIds.has(task.miniGoalId)
    );
  }

  // ─────────────────────────────────────────────
  // Proof
  // ─────────────────────────────────────────────

  async createProof(proof: Proof): Promise<Proof> {
    this.proofs.push(proof);
    return proof;
  }

  async getProof(id: string): Promise<Proof | null> {
    return this.proofs.find((proof) => proof.id === id) ?? null;
  }

  async listProofByTask(taskId: string): Promise<Proof[]> {
    return this.proofs.filter(
      (proof) => proof.taskId === taskId
    );
  }

  async updateProof(proof: Proof): Promise<Proof> {
    const index = this.proofs.findIndex(
      (existingProof) => existingProof.id === proof.id
    );

    if (index === -1) {
      throw new Error(`Proof "${proof.id}" was not found.`);
    }

    this.proofs[index] = proof;
    return proof;
  }

  async deleteProof(id: string): Promise<void> {
    const index = this.proofs.findIndex(
      (proof) => proof.id === id
    );

    if (index !== -1) {
      this.proofs.splice(index, 1);
    }
  }

  // ─────────────────────────────────────────────
  // Activities
  // ─────────────────────────────────────────────

  async createActivity(
    activity: Activity
  ): Promise<Activity> {
    this.activities.push(activity);
    return activity;
  }

  async getActivity(
    id: string
  ): Promise<Activity | null> {
    return (
      this.activities.find(
        (activity) => activity.id === id
      ) ?? null
    );
  }

  async listActivitiesByGoal(
    goalId: string
  ): Promise<Activity[]> {
    return this.activities.filter(
      (activity) => activity.goalId === goalId
    );
  }

  async listActivitiesByTask(
    taskId: string
  ): Promise<Activity[]> {
    return this.activities.filter(
      (activity) => activity.taskId === taskId
    );
  }

  async updateActivity(
    activity: Activity
  ): Promise<Activity> {
    const index = this.activities.findIndex(
      (existingActivity) =>
        existingActivity.id === activity.id
    );

    if (index === -1) {
      throw new Error(
        `Activity "${activity.id}" was not found.`
      );
    }

    this.activities[index] = activity;
    return activity;
  }

  // ─────────────────────────────────────────────
  // Commitments
  // ─────────────────────────────────────────────

  async createCommitment(
    commitment: Commitment
  ): Promise<Commitment> {
    this.commitments.push(commitment);
    return commitment;
  }

  async getCommitment(
    id: string
  ): Promise<Commitment | null> {
    return (
      this.commitments.find(
        (commitment) => commitment.id === id
      ) ?? null
    );
  }

  async listCommitmentsByGoal(
    goalId: string
  ): Promise<Commitment[]> {
    return this.commitments.filter(
      (commitment) => commitment.goalId === goalId
    );
  }

  async listCommitmentsByTask(
    taskId: string
  ): Promise<Commitment[]> {
    return this.commitments.filter(
      (commitment) => commitment.taskId === taskId
    );
  }

  async updateCommitment(
    commitment: Commitment
  ): Promise<Commitment> {
    const index = this.commitments.findIndex(
      (existingCommitment) =>
        existingCommitment.id === commitment.id
    );

    if (index === -1) {
      throw new Error(
        `Commitment "${commitment.id}" was not found.`
      );
    }

    this.commitments[index] = commitment;
    return commitment;
  }

  // ─────────────────────────────────────────────
  // Ideas
  // ─────────────────────────────────────────────

  async createIdea(idea: Idea): Promise<Idea> {
    this.ideas.push(idea);
    return idea;
  }

  async getIdea(id: string): Promise<Idea | null> {
    return this.ideas.find((idea) => idea.id === id) ?? null;
  }

  async listIdeas(): Promise<Idea[]> {
    return [...this.ideas];
  }

  async updateIdea(idea: Idea): Promise<Idea> {
    const index = this.ideas.findIndex(
      (existingIdea) => existingIdea.id === idea.id
    );

    if (index === -1) {
      throw new Error(`Idea "${idea.id}" was not found.`);
    }

    this.ideas[index] = idea;
    return idea;
  }

  // ─────────────────────────────────────────────
  // Inbox
  // ─────────────────────────────────────────────

  async createInboxItem(
    item: InboxItem
  ): Promise<InboxItem> {
    this.inboxItems.push(item);
    return item;
  }

  async getInboxItem(
    id: string
  ): Promise<InboxItem | null> {
    return (
      this.inboxItems.find(
        (item) => item.id === id
      ) ?? null
    );
  }

  async listInboxItems(): Promise<InboxItem[]> {
    return [...this.inboxItems];
  }

  async updateInboxItem(
    item: InboxItem
  ): Promise<InboxItem> {
    const index = this.inboxItems.findIndex(
      (existingItem) => existingItem.id === item.id
    );

    if (index === -1) {
      throw new Error(
        `Inbox item "${item.id}" was not found.`
      );
    }

    this.inboxItems[index] = item;
    return item;
  }

  // ─────────────────────────────────────────────
  // Research / R&D
  // ─────────────────────────────────────────────

  async createResearchProject(
    research: ResearchProject
  ): Promise<ResearchProject> {
    this.researchProjects.push(research);
    return research;
  }

  async getResearchProject(
    id: string
  ): Promise<ResearchProject | null> {
    return (
      this.researchProjects.find(
        (research) => research.id === id
      ) ?? null
    );
  }

  async listResearchProjects(): Promise<ResearchProject[]> {
    return [...this.researchProjects];
  }

  async listResearchProjectsByGoal(
    goalId: string
  ): Promise<ResearchProject[]> {
    return this.researchProjects.filter(
      (research) => research.goalId === goalId
    );
  }

  async updateResearchProject(
    research: ResearchProject
  ): Promise<ResearchProject> {
    const index = this.researchProjects.findIndex(
      (existingResearch) =>
        existingResearch.id === research.id
    );

    if (index === -1) {
      throw new Error(
        `Research project "${research.id}" was not found.`
      );
    }

    this.researchProjects[index] = research;
    return research;
  }

  async createResearchFinding(
    finding: ResearchFinding
  ): Promise<ResearchFinding> {
    this.researchFindings.push(finding);
    return finding;
  }

  async getResearchFinding(
    id: string
  ): Promise<ResearchFinding | null> {
    return (
      this.researchFindings.find(
        (finding) => finding.id === id
      ) ?? null
    );
  }

  async listResearchFindings(
    researchId: string
  ): Promise<ResearchFinding[]> {
    return this.researchFindings.filter(
      (finding) => finding.researchId === researchId
    );
  }

  async updateResearchFinding(
    finding: ResearchFinding
  ): Promise<ResearchFinding> {
    const index = this.researchFindings.findIndex(
      (existingFinding) =>
        existingFinding.id === finding.id
    );

    if (index === -1) {
      throw new Error(
        `Research finding "${finding.id}" was not found.`
      );
    }

    this.researchFindings[index] = finding;
    return finding;
  }

  async createResearchSource(
    source: ResearchSource
  ): Promise<ResearchSource> {
    this.researchSources.push(source);
    return source;
  }

  async getResearchSource(
    id: string
  ): Promise<ResearchSource | null> {
    return (
      this.researchSources.find(
        (researchSource) =>
          researchSource.id === id
      ) ?? null
    );
  }

  async listResearchSources(
    researchId: string
  ): Promise<ResearchSource[]> {
    return this.researchSources.filter(
      (source) => source.researchId === researchId
    );
  }

  async updateResearchSource(
    source: ResearchSource
  ): Promise<ResearchSource> {
    const index = this.researchSources.findIndex(
      (existingSource) =>
        existingSource.id === source.id
    );

    if (index === -1) {
      throw new Error(
        `Research source "${source.id}" was not found.`
      );
    }

    this.researchSources[index] = source;
    return source;
  }

  // ─────────────────────────────────────────────
  // Decisions
  // ─────────────────────────────────────────────

  async createDecision(
    decision: Decision
  ): Promise<Decision> {
    this.decisions.push(decision);
    return decision;
  }

  async getDecision(
    id: string
  ): Promise<Decision | null> {
    return (
      this.decisions.find(
        (decision) => decision.id === id
      ) ?? null
    );
  }

  async listDecisions(): Promise<Decision[]> {
    return [...this.decisions];
  }

  async updateDecision(
    decision: Decision
  ): Promise<Decision> {
    const index = this.decisions.findIndex(
      (existingDecision) =>
        existingDecision.id === decision.id
    );

    if (index === -1) {
      throw new Error(
        `Decision "${decision.id}" was not found.`
      );
    }

    this.decisions[index] = decision;
    return decision;
  }

  // ─────────────────────────────────────────────
  // AI Memory
  // ─────────────────────────────────────────────

  async createMemory(memory: AIMemory): Promise<AIMemory> {
    this.memories.push(memory);
    return memory;
  }

  async getMemory(id: string): Promise<AIMemory | null> {
    return (
      this.memories.find(
        (memory) => memory.id === id
      ) ?? null
    );
  }

  async listMemories(): Promise<AIMemory[]> {
    return [...this.memories];
  }

  async listMemoriesByGoal(
    goalId: string
  ): Promise<AIMemory[]> {
    return this.memories.filter(
      (memory) =>
        memory.scope === "goal" &&
        memory.goalId === goalId
    );
  }

  async updateMemory(memory: AIMemory): Promise<AIMemory> {
    const index = this.memories.findIndex(
      (existingMemory) =>
        existingMemory.id === memory.id
    );

    if (index === -1) {
      throw new Error(
        `Memory "${memory.id}" was not found.`
      );
    }

    this.memories[index] = memory;
    return memory;
  }

  // ─────────────────────────────────────────────
  // Pattern Lab
  // ─────────────────────────────────────────────

  async createPattern(pattern: Pattern): Promise<Pattern> {
    this.patterns.push(pattern);
    return pattern;
  }

  async getPattern(id: string): Promise<Pattern | null> {
    return (
      this.patterns.find(
        (pattern) => pattern.id === id
      ) ?? null
    );
  }

  async listPatterns(): Promise<Pattern[]> {
    return [...this.patterns];
  }

  async updatePattern(pattern: Pattern): Promise<Pattern> {
    const index = this.patterns.findIndex(
      (existingPattern) =>
        existingPattern.id === pattern.id
    );

    if (index === -1) {
      throw new Error(
        `Pattern "${pattern.id}" was not found.`
      );
    }

    this.patterns[index] = pattern;
    return pattern;
  }

  async createExperiment(
    experiment: Experiment
  ): Promise<Experiment> {
    this.experiments.push(experiment);
    return experiment;
  }

  async getExperiment(
    id: string
  ): Promise<Experiment | null> {
    return (
      this.experiments.find(
        (experiment) => experiment.id === id
      ) ?? null
    );
  }

  async listExperiments(): Promise<Experiment[]> {
    return [...this.experiments];
  }

  async updateExperiment(
    experiment: Experiment
  ): Promise<Experiment> {
    const index = this.experiments.findIndex(
      (existingExperiment) =>
        existingExperiment.id === experiment.id
    );

    if (index === -1) {
      throw new Error(
        `Experiment "${experiment.id}" was not found.`
      );
    }

    this.experiments[index] = experiment;
    return experiment;
  }

  // ─────────────────────────────────────────────
  // Approvals
  // ─────────────────────────────────────────────

  async createApproval(
    approval: ApprovalRequest
  ): Promise<ApprovalRequest> {
    this.approvals.push(approval);
    return approval;
  }

  async getApproval(
    id: string
  ): Promise<ApprovalRequest | null> {
    return (
      this.approvals.find(
        (approval) => approval.id === id
      ) ?? null
    );
  }

  async listApprovals(): Promise<ApprovalRequest[]> {
    return [...this.approvals];
  }

  async updateApproval(
    approval: ApprovalRequest
  ): Promise<ApprovalRequest> {
    const index = this.approvals.findIndex(
      (existingApproval) =>
        existingApproval.id === approval.id
    );

    if (index === -1) {
      throw new Error(
        `Approval "${approval.id}" was not found.`
      );
    }

    this.approvals[index] = approval;
    return approval;
  }

  // ─────────────────────────────────────────────
  // Overrides / Lifelines
  // ─────────────────────────────────────────────

  async createOverride(
    override: Override
  ): Promise<Override> {
    this.overrides.push(override);
    return override;
  }

  async getOverride(
    id: string
  ): Promise<Override | null> {
    return (
      this.overrides.find(
        (override) => override.id === id
      ) ?? null
    );
  }

  async listOverrides(): Promise<Override[]> {
    return [...this.overrides];
  }

  async updateOverride(
    override: Override
  ): Promise<Override> {
    const index = this.overrides.findIndex(
      (existingOverride) =>
        existingOverride.id === override.id
    );

    if (index === -1) {
      throw new Error(
        `Override "${override.id}" was not found.`
      );
    }

    this.overrides[index] = override;
    return override;
  }

  // ─────────────────────────────────────────────
  // Notifications
  // ─────────────────────────────────────────────

  async createNotification(
    notification: Notification
  ): Promise<Notification> {
    this.notifications.push(notification);
    return notification;
  }

  async getNotification(
    id: string
  ): Promise<Notification | null> {
    return (
      this.notifications.find(
        (notification) =>
          notification.id === id
      ) ?? null
    );
  }

  async listNotifications(): Promise<Notification[]> {
    return [...this.notifications];
  }

  async updateNotification(
    notification: Notification
  ): Promise<Notification> {
    const index = this.notifications.findIndex(
      (existingNotification) =>
        existingNotification.id === notification.id
    );

    if (index === -1) {
      throw new Error(
        `Notification "${notification.id}" was not found.`
      );
    }

    this.notifications[index] = notification;
    return notification;
  }

  // ─────────────────────────────────────────────
  // Interventions
  // ─────────────────────────────────────────────

  async createIntervention(
    intervention: Intervention
  ): Promise<Intervention> {
    this.interventions.push(intervention);
    return intervention;
  }

  async getIntervention(
    id: string
  ): Promise<Intervention | null> {
    return (
      this.interventions.find(
        (item) => item.id === id
      ) ?? null
    );
  }

  async listInterventions(): Promise<Intervention[]> {
    return [...this.interventions];
  }

  async updateIntervention(
    intervention: Intervention
  ): Promise<Intervention> {
    const index = this.interventions.findIndex(
      (existingIntervention) =>
        existingIntervention.id === intervention.id
    );

    if (index === -1) {
      throw new Error(
        `Intervention "${intervention.id}" was not found.`
      );
    }

    this.interventions[index] = intervention;
    return intervention;
  }

  // ─────────────────────────────────────────────
  // Accountability history
  // ─────────────────────────────────────────────

  async createGoalHealthSnapshot(
    snapshot: GoalHealthSnapshot
  ): Promise<GoalHealthSnapshot> {
    this.goalHealthSnapshots.push(snapshot);
    return snapshot;
  }

  async getGoalHealthSnapshot(
    id: string
  ): Promise<GoalHealthSnapshot | null> {
    return (
      this.goalHealthSnapshots.find(
        (snapshot) => snapshot.id === id
      ) ?? null
    );
  }

  async listGoalHealthSnapshots(
    goalId: string
  ): Promise<GoalHealthSnapshot[]> {
    return this.goalHealthSnapshots.filter(
      (snapshot) => snapshot.goalId === goalId
    );
  }

  // ─────────────────────────────────────────────
  // Security
  // ─────────────────────────────────────────────

  async createSecurityEvent(
    event: SecurityEvent
  ): Promise<SecurityEvent> {
    this.securityEvents.push(event);
    return event;
  }

  async listSecurityEvents(): Promise<SecurityEvent[]> {
    return [...this.securityEvents];
  }

  async createAuditEvent(
    event: AuditEvent
  ): Promise<AuditEvent> {
    this.auditEvents.push(event);
    return event;
  }

  async listAuditEvents(): Promise<AuditEvent[]> {
    return [...this.auditEvents];
  }

  // ─────────────────────────────────────────────
  // Recovery
  // ─────────────────────────────────────────────

  async createRecoveryRecord(
    record: RecoveryRecord
  ): Promise<RecoveryRecord> {
    this.recoveryRecords.push(record);
    return record;
  }

  async getRecoveryRecord(
    id: string
  ): Promise<RecoveryRecord | null> {
    return (
      this.recoveryRecords.find(
        (record) => record.id === id
      ) ?? null
    );
  }

  async listRecoveryRecords(): Promise<RecoveryRecord[]> {
    return [...this.recoveryRecords];
  }

  async updateRecoveryRecord(
    record: RecoveryRecord
  ): Promise<RecoveryRecord> {
    const index = this.recoveryRecords.findIndex(
      (existingRecord) =>
        existingRecord.id === record.id
    );

    if (index === -1) {
      throw new Error(
        `Recovery record "${record.id}" was not found.`
      );
    }

    this.recoveryRecords[index] = record;
    return record;
  }

  // ─────────────────────────────────────────────
  // System settings
  // ─────────────────────────────────────────────

  async getSetting(
    key: string
  ): Promise<SystemSetting | null> {
    return (
      this.settings.find(
        (setting) => setting.key === key
      ) ?? null
    );
  }

  async setSetting(
    setting: SystemSetting
  ): Promise<SystemSetting> {
    const index = this.settings.findIndex(
      (existingSetting) =>
        existingSetting.key === setting.key
    );

    if (index === -1) {
      this.settings.push(setting);
    } else {
      this.settings[index] = setting;
    }

    return setting;
  }

  async listSettings(): Promise<SystemSetting[]> {
    return [...this.settings];
  }
}