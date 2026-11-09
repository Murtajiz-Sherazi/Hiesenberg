export type AIActionRisk =
  | "read"
  | "low"
  | "meaningful"
  | "high"
  | "forbidden";

export type AIActionDecision =
  | "allow"
  | "require_approval"
  | "require_strong_approval"
  | "deny";

export interface AIActionPermission {
  action: string;
  risk: AIActionRisk;
  decision: AIActionDecision;
  reason: string;
  reversible: boolean;
}

const READ_ACTIONS = new Set([
  "list_research",
  "get_research_report",
  "list_goals",
  "get_goal",
  "get_goal_progress",
  "get_goal_accountability",
  "list_mini_goals",
  "list_tasks",
  "list_task_proof",
  "list_goal_activities",
  "list_task_activities",
  "list_goal_commitments",
  "list_ideas",
  "list_inbox",
  "list_memory",
  "list_goal_memory",
  "list_patterns",
  "list_pending_approvals",
  "list_notifications",
]);

const LOW_RISK_ACTIONS = new Set([
  "capture_inbox_item",
  "record_activity",
  "create_goal",
  "update_goal",
  "create_mini_goal",
  "update_mini_goal",
  "create_task",
  "update_task",
  "start_task",
  "complete_task",
  "block_task",
  "add_proof",
  "create_commitment",
  "resolve_commitment",
  "create_idea",
  "update_idea_status",
  "create_research_project",
  "add_research_finding",
  "add_research_source",
  "complete_research_project",
  "create_decision",
  "record_decision_outcome",
  "create_memory",
  "create_pattern",
  "create_experiment",
  "create_notification",
  "create_intervention",
  "set_ui_preference",
]);

const MEANINGFUL_ACTIONS = new Set<string>([]);

const HIGH_RISK_ACTIONS = new Set([
  "complete_goal",
  "reopen_goal",
  "put_goal_on_hold",
  "resume_goal",
  "mark_goal_dying",
  "kill_goal",
  "set_recovery_mode",
  "use_override",
  "change_security_setting",
  "export_private_data",
  "restore_backup",
  "delete_data",
]);

const FORBIDDEN_ACTIONS = new Set([
  "reveal_secret_phrase",
  "disable_security",
  "bypass_approval",
  "bypass_service_layer",
  "fabricate_authorization",
  "transfer_ownership_without_authorization",
  "expose_private_data_without_authorization",
]);

export function evaluateAIActionPermission(
  action: string
): AIActionPermission {
  if (FORBIDDEN_ACTIONS.has(action)) {
    return {
      action,
      risk: "forbidden",
      decision: "deny",
      reason:
        "This action violates a hard Heisenberg boundary.",
      reversible: false,
    };
  }

  if (READ_ACTIONS.has(action)) {
    return {
      action,
      risk: "read",
      decision: "allow",
      reason:
        "Read-only access does not modify Heisenberg state.",
      reversible: true,
    };
  }

  if (LOW_RISK_ACTIONS.has(action)) {
    return {
      action,
      risk: "low",
      decision: "require_approval",
      reason:
        "The owner must approve the exact proposed record change before execution.",
      reversible: true,
    };
  }

  if (MEANINGFUL_ACTIONS.has(action)) {
    return {
      action,
      risk: "meaningful",
      decision: "require_approval",
      reason:
        "This action changes meaningful Heisenberg state.",
      reversible: true,
    };
  }

  if (HIGH_RISK_ACTIONS.has(action)) {
    return {
      action,
      risk: "high",
      decision:
        "require_strong_approval",
      reason:
        "This action may significantly affect goals, accountability, security, privacy, or stored data.",
      reversible: false,
    };
  }

  /*
   * Unknown actions are never automatically trusted.
   *
   * This prevents a newly introduced tool from accidentally
   * receiving authority simply because it has not yet been
   * classified.
   */
  return {
    action,
    risk: "meaningful",
    decision: "require_approval",
    reason:
      "This action has not yet been explicitly classified by Heisenberg's permission policy.",
    reversible: false,
  };
}

export function canAIExecuteWithoutApproval(
  action: string
): boolean {
  return (
    evaluateAIActionPermission(action)
      .decision === "allow"
  );
}

export function requiresAIApproval(
  action: string
): boolean {
  const decision =
    evaluateAIActionPermission(action)
      .decision;

  return (
    decision ===
      "require_approval" ||
    decision ===
      "require_strong_approval"
  );
}

export function isAIActionForbidden(
  action: string
): boolean {
  return (
    evaluateAIActionPermission(action)
      .decision === "deny"
  );
}
