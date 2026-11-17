export type GoalStatus =
  | "active"
  | "on_hold"
  | "completed"
  | "dying"
  | "dead";

export type GoalPriority =
  | "low"
  | "medium"
  | "high"
  | "critical";

export type MiniGoalStatus =
  | "active"
  | "completed"
  | "on_hold";

export type TaskStatus =
  | "not_started"
  | "in_progress"
  | "blocked"
  | "completed"
  | "skipped"
  | "cancelled";

export type ProofType =
  | "file"
  | "image"
  | "document"
  | "screenshot"
  | "link"
  | "text"
  | "other";

export type ProofVerificationStatus =
  | "pending"
  | "verified"
  | "rejected"
  | "challenged"
  | "overridden";

export type ActivityType =
  | "work"
  | "study"
  | "research"
  | "planning"
  | "meeting"
  | "exercise"
  | "administrative"
  | "other";

export type CommitmentType =
  | "self"
  | "other_person"
  | "organization";

export type CommitmentStatus =
  | "active"
  | "kept"
  | "broken"
  | "cancelled"
  | "expired";

export type IdeaStatus =
  | "new"
  | "considered"
  | "promising"
  | "ready_for_goal"
  | "on_hold"
  | "expired"
  | "converted"
  | "archived";

export type InboxItemType =
  | "idea"
  | "task"
  | "activity"
  | "note"
  | "reminder"
  | "thought";

export type InboxItemStatus =
  | "unprocessed"
  | "processed"
  | "dismissed";

export type RndStatus =
  | "active"
  | "completed"
  | "archived";

export type RndEvidenceType =
  | "fact"
  | "assumption"
  | "estimate"
  | "interpretation"
  | "uncertain"
  | "conflicting_evidence";

export type DecisionStatus =
  | "proposed"
  | "active"
  | "superseded"
  | "reversed"
  | "completed";

export type MemoryScope =
  | "global"
  | "goal"
  | "cross_goal";

export type MemoryStrength =
  | "weak"
  | "moderate"
  | "strong"
  | "core";

export type PatternStatus =
  | "hypothesis"
  | "supported"
  | "confirmed"
  | "disputed"
  | "inactive";

export type PatternPolarity =
  | "positive"
  | "negative"
  | "neutral";

export type PatternEvidenceLevel =
  | "fact"
  | "hypothesis"
  | "unknown";

export type ExperimentStatus =
  | "proposed"
  | "approved"
  | "active"
  | "completed"
  | "cancelled";

export type ApprovalType =
  | "meaningful_change"
  | "major_structural_change"
  | "external_disclosure"
  | "security_change"
  | "destructive_action"
  | "automation_change"
  | "memory_change"
  | "research_impact"
  | "other";

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "expired"
  | "cancelled";

export type OverrideType =
  | "task"
  | "deadline"
  | "proof"
  | "accountability"
  | "ai_recommendation"
  | "security"
  | "other";

export type OverrideStatus =
  | "available"
  | "used"
  | "locked"
  | "recovered";

export type NotificationChannel =
  | "in_app"
  | "push"
  | "email";

export type NotificationPriority =
  | "low"
  | "normal"
  | "high"
  | "critical";

export type NotificationStatus =
  | "scheduled"
  | "sent"
  | "read"
  | "dismissed"
  | "cancelled";

export type InterventionType =
  | "reminder"
  | "reality_check"
  | "challenge"
  | "warning"
  | "recovery"
  | "escalation"
  | "positive_feedback";

export type RecoveryMode =
  | "normal"
  | "recovery";

export type SecurityEventType =
  | "login"
  | "logout"
  | "authentication_failure"
  | "mfa_change"
  | "security_change"
  | "export"
  | "recovery"
  | "secret_verification"
  | "suspicious_activity"
  | "permission_change"
  | "ownership_change"
  | "data_deletion"
  | "backup"
  | "restore"
  | "tamper_detection"
  | "other";

export type AuditEventType =
  | "goal_created"
  | "goal_updated"
  | "goal_completed"
  | "goal_reopened"
  | "goal_dead"
  | "task_created"
  | "task_started"
  | "task_completed"
  | "task_skipped"
  | "task_cancelled"
  | "task_blocked"
  | "proof_added"
  | "proof_verified"
  | "proof_rejected"
  | "override_used"
  | "approval_requested"
  | "approval_decided"
  | "memory_changed"
  | "pattern_detected"
  | "decision_created"
  | "research_updated"
  | "security_change"
  | "recovery"
  | "export"
  | "other";

export type RecoveryStatus =
  | "available"
  | "in_progress"
  | "completed"
  | "failed"
  | "cancelled";

export interface Goal {
  id: string;
  name: string;
  description?: string;
  why?: string;
  category?: string;
  priority: GoalPriority;
  status: GoalStatus;
  targetDate?: string;
  expectedPace?: string;
  successCriteria?: string[];
  notes?: string;
  recoveryMode?: RecoveryMode;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
  deadAt?: string;
}

export interface MiniGoal {
  id: string;
  goalId: string;
  name: string;
  description?: string;
  status: MiniGoalStatus;
  targetDate?: string;
  expectedDurationDays?: number;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
}

export type TaskOwner = "user" | "heisenberg";

export interface Task {
  id: string;
  miniGoalId: string;
  owner?: TaskOwner;
  name: string;
  description?: string;
  status: TaskStatus;
  weight: number;
  difficulty?: number;
  estimatedMinutes?: number;
  deadline?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  skippedAt?: string;
  cancelledAt?: string;
  blockedAt?: string;
  blockReason?: string;
}

export interface Proof {
  id: string;
  taskId: string;
  type: ProofType;
  name?: string;
  location?: string;
  content?: string;
  description?: string;
  verificationStatus: ProofVerificationStatus;
  verificationReason?: string;
  verifiedAt?: string;
  challengedAt?: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  taskId?: string;
  goalId?: string;
  type: ActivityType;
  description: string;
  startedAt: string;
  completedAt?: string;
  actualMinutes?: number;
  createdAt: string;
}

export interface Commitment {
  id: string;
  goalId?: string;
  taskId?: string;
  type: CommitmentType;
  description: string;
  dueAt?: string;
  status: CommitmentStatus;
  brokenReason?: string;
  recoveryAction?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface Idea {
  id: string;
  name: string;
  description?: string;
  status: IdeaStatus;
  category?: string;
  notes?: string;
  readinessReason?: string;
  createdAt: string;
  updatedAt?: string;
  convertedGoalId?: string;
  initialActionDueAt?: string;
  reviewAt?: string;
}

export interface InboxItem {
  id: string;
  type: InboxItemType;
  title: string;
  content?: string;
  status: InboxItemStatus;
  source?: string;
  createdAt: string;
  processedAt?: string;
}

export interface ResearchProject {
  id: string;
  title: string;
  description?: string;
  status: RndStatus;
  goalId?: string;
  taskId?: string;
  ideaId?: string;
  problemId?: string;
  decisionId?: string;
  conclusion?: string;
  uncertainty?: string;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
}

export interface ResearchFinding {
  id: string;
  researchId: string;
  title: string;
  content: string;
  evidenceType: RndEvidenceType;
  confidence?: number;
  sourceIds?: string[];
  createdAt: string;
}

export interface ResearchSource {
  id: string;
  researchId: string;
  title: string;
  url?: string;
  publisher?: string;
  accessedAt?: string;
  reliability?: number;
  relevance?: number;
  independence?: number;
  potentialBias?: string;
  notes?: string;
  createdAt: string;
}

export interface Decision {
  id: string;
  title: string;
  description: string;
  status: DecisionStatus;
  goalId?: string;
  taskId?: string;
  researchId?: string;
  options?: string[];
  selectedOption?: string;
  reasoning?: string;
  expectedOutcome?: string;
  actualOutcome?: string;
  uncertainty?: string;
  createdAt: string;
  decidedAt?: string;
  resolvedAt?: string;
}

export interface AIMemory {
  id: string;
  scope: MemoryScope;
  goalId?: string;
  title: string;
  content: string;
  strength: MemoryStrength;
  confidence?: number;
  evidenceCount?: number;
  sourcePatternIds?: string[];
  neverLearn?: boolean;
  createdAt: string;
  updatedAt?: string;
  lastConfirmedAt?: string;
  decayedAt?: string;
  knowledge?: {
    version: 1;
    kind: "episodic" | "semantic" | "project" | "commitment" | "interaction" | "outcome";
    certainty: "user_stated" | "preference" | "inference" | "hypothesis" | "unknown";
    revision: number;
    sources: Array<{ kind: "conversation" | "manual" | "unknown"; observedAt: string; threadId?: string; messageId?: string }>;
    history: Array<{ revision: number; title: string; content: string; certainty: string; supersededAt: string; sources: NonNullable<AIMemory["knowledge"]>["sources"] }>;
  };
}

export interface Pattern {
  id: string;
  title: string;
  description: string;
  status: PatternStatus;
  polarity: PatternPolarity;
  evidenceLevel: PatternEvidenceLevel;
  confidence?: number;
  evidenceCount?: number;
  domains?: string[];
  relatedGoalIds?: string[];
  relatedTaskIds?: string[];
  countermeasures?: string[];
  earlyWarningSignals?: string[];
  createdAt: string;
  updatedAt?: string;
  lastObservedAt?: string;
}

export interface Experiment {
  id: string;
  title: string;
  hypothesis: string;
  conditions?: string[];
  expectedOutcome?: string;
  actualOutcome?: string;
  confounders?: string[];
  status: ExperimentStatus;
  relatedPatternId?: string;
  goalId?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface ApprovalRequest {
  id: string;
  type: ApprovalType;
  title: string;
  description: string;
  proposedChange: string;
  affectedObjects?: string[];
  impact?: string;
  reversible?: boolean;
  status: ApprovalStatus;
  createdAt: string;
  decidedAt?: string;
  decisionReason?: string;
  expiresAt?: string;
  executedAt?: string;
  executionObjectId?: string;
  conversationId?: string;
  proposalMessageId?: string;
}

export interface Override {
  id: string;
  type: OverrideType;
  name: string;
  status: OverrideStatus;
  remainingUses?: number;
  reason?: string;
  createdAt: string;
  usedAt?: string;
  recoveredAt?: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  channel: NotificationChannel;
  priority: NotificationPriority;
  status: NotificationStatus;
  scheduledAt?: string;
  sentAt?: string;
  readAt?: string;
  dismissedAt?: string;
  goalId?: string;
  taskId?: string;
  createdAt: string;
}

export interface Intervention {
  id: string;
  type: InterventionType;
  title: string;
  message: string;
  reason?: string;
  goalId?: string;
  taskId?: string;
  pressure?: number;
  createdAt: string;
  deliveredAt?: string;
  response?: string;
  effective?: boolean;
}

export interface SecurityEvent {
  id: string;
  type: SecurityEventType;
  actor?: string;
  affectedObject?: string;
  authorization?: string;
  result: "success" | "failure" | "blocked";
  context?: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  type: AuditEventType;
  actor?: string;
  objectType?: string;
  objectId?: string;
  authorization?: string;
  result?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RecoveryRecord {
  id: string;
  status: RecoveryStatus;
  source?: string;
  checkpoint?: string;
  affectedObjects?: string[];
  recoveredObjects?: string[];
  corruptedObjects?: string[];
  destroyedObjects?: string[];
  reason?: string;
  createdAt: string;
  completedAt?: string;
}

export interface GoalHealthSnapshot {
  id: string;
  goalId: string;
  health:
    | "healthy"
    | "at_risk"
    | "critical"
    | "dying"
    | "on_hold";
  pressure: number;
  reasons: string[];
  createdAt: string;
}

export interface SystemSetting {
  id: string;
  key: string;
  value: string;
  updatedAt: string;
}
