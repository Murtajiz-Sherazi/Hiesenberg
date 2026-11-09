export const ACTION_FIELDS: Record<string, string[]> = {
  delete_data: ["objectType", "objectId"],
  list_goals: [], get_goal: ["goalId"], get_goal_progress: ["goalId"], get_goal_accountability: ["goalId"],
  list_mini_goals: ["goalId"], list_tasks: ["goalId"], list_ideas: [], list_memory: [], list_patterns: [],
  list_pending_approvals: [], list_notifications: [],
  list_research: [], get_research_report: ["researchId"],
  create_goal: ["name"], create_mini_goal: ["goalId", "name"], create_task: ["miniGoalId", "name"],
  update_mini_goal: ["miniGoalId"],
  update_goal: ["goalId"], update_task: ["taskId"], start_task: ["taskId"], complete_task: ["taskId"], block_task: ["taskId", "reason"],
  create_idea: ["name"], capture_inbox_item: ["title"], create_research_project: ["title"],
  add_research_finding: ["researchId", "title", "content"], add_research_source: ["researchId", "title"],
  complete_research_project: ["researchId", "conclusion"], create_decision: ["title", "description"],
  create_memory: ["title", "content"], create_notification: ["title", "message"], set_ui_preference: ["key"],
  create_pattern: ["title", "description"],
  complete_goal: ["goalId"], reopen_goal: ["goalId"], put_goal_on_hold: ["goalId"], resume_goal: ["goalId"],
};

export function validateAction(value: unknown): asserts value is { action: string; args?: Record<string, unknown>; alias?: string; reason?: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid action object.");
  const action = value as Record<string, unknown>;
  if (typeof action.action !== "string" || !Object.hasOwn(ACTION_FIELDS, action.action)) throw new Error("This action is unavailable.");
  if (action.alias !== undefined && (typeof action.alias !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(action.alias))) throw new Error("Invalid action alias.");
  if (action.reason !== undefined && (typeof action.reason !== "string" || action.reason.length > 2000)) throw new Error("Invalid action reason.");
  const args = action.args ?? {};
  if (!args || typeof args !== "object" || Array.isArray(args) || JSON.stringify(args).length > 16000) throw new Error("Invalid action arguments.");
  const fields = args as Record<string, unknown>;
  for (const required of ACTION_FIELDS[action.action]) {
    if (typeof fields[required] !== "string" || !fields[required].trim()) throw new Error(`Missing ${required}.`);
  }
  const enums: Record<string, string[]> = {
    priority: action.action === "create_notification" ? ["low", "normal", "high", "critical"] : ["low", "medium", "high", "critical"],
    owner: ["user", "heisenberg"], scope: ["global", "goal", "cross_goal"], strength: ["weak", "moderate", "strong", "core"],
    evidenceType: ["fact", "assumption", "estimate", "interpretation", "uncertain", "conflicting_evidence"], channel: ["in_app"],
  };
  for (const [key, allowed] of Object.entries(enums)) {
    if (fields[key] !== undefined && !allowed.includes(String(fields[key]))) throw new Error(`Invalid ${key}.`);
  }
  for (const key of ["weight", "difficulty", "estimatedMinutes", "expectedDurationDays", "confidence"]) {
    if (fields[key] !== undefined && (typeof fields[key] !== "number" || !Number.isFinite(fields[key]) || fields[key] < 0)) throw new Error(`Invalid ${key}.`);
  }
  if (fields.url !== undefined && (typeof fields.url !== "string" || !/^https?:\/\//i.test(fields.url))) throw new Error("Sources require an HTTP(S) URL.");
  if (action.action.startsWith("update_") && (!fields.changes || typeof fields.changes !== "object" || Array.isArray(fields.changes))) throw new Error("Changes must be an object.");
}
