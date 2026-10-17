import { HeisenbergService } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { evaluateAIActionPermission } from "@/ai/permissions";
import { enqueueResearchJob } from "@/ai/autonomyJobs";

const service = new HeisenbergService(repository);

export type HeisenbergAction = {
  action: string;
  args?: Record<string, unknown>;
  alias?: string;
  reason?: string;
};

export type HeisenbergActionResult = {
  action: string;
  alias?: string;
  status: "executed" | "approval_required" | "denied" | "failed";
  objectType?: string;
  objectId?: string;
  approvalId?: string;
  message: string;
  data?: unknown;
};

type AliasMap = Map<string, string>;

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function resolve(value: unknown, aliases: AliasMap): unknown {
  if (typeof value === "string" && value.startsWith("$")) {
    return aliases.get(value.slice(1)) ?? value;
  }
  if (Array.isArray(value)) return value.map((item) => resolve(item, aliases));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, resolve(item, aliases)]));
  }
  return value;
}

function approvalType(action: string) {
  if (action.includes("delete") || action.includes("kill")) return "destructive_action" as const;
  if (action.includes("security") || action.includes("key")) return "security_change" as const;
  if (action.includes("export") || action.includes("share")) return "external_disclosure" as const;
  return "major_structural_change" as const;
}

async function audit(result: HeisenbergActionResult, reason?: string) {
  await service.recordAuditEvent({
    type: "other",
    actor: "professor_heisenberg",
    objectType: result.objectType,
    objectId: result.objectId,
    result: result.status,
    metadata: {
      source: "heisenberg_action_engine",
      action: result.action,
      alias: result.alias,
      message: result.message,
      reason,
      navigation: result.objectType && result.objectId ? { objectType: result.objectType, objectId: result.objectId } : undefined,
    },
  });
}

async function executeAllowed(action: HeisenbergAction, aliases: AliasMap): Promise<HeisenbergActionResult> {
  const args = resolve(action.args ?? {}, aliases) as Record<string, unknown>;
  let data: any;
  let objectType: string | undefined;

  switch (action.action) {
    case "create_goal":
      data = await service.createGoal({
        name: text(args.name) ?? "Untitled goal",
        description: text(args.description),
        why: text(args.why),
        category: text(args.category),
        priority: (text(args.priority) as "low" | "medium" | "high" | "critical") ?? "medium",
        targetDate: text(args.targetDate),
        expectedPace: text(args.expectedPace),
        successCriteria: Array.isArray(args.successCriteria) ? args.successCriteria.filter((x): x is string => typeof x === "string") : undefined,
        notes: text(args.notes),
      });
      objectType = "goal";
      break;

    case "create_mini_goal":
      data = await service.createMiniGoal({
        goalId: text(args.goalId) ?? "",
        name: text(args.name) ?? "Untitled mini-goal",
        description: text(args.description),
        targetDate: text(args.targetDate),
        expectedDurationDays: numberValue(args.expectedDurationDays),
      });
      objectType = "mini_goal";
      break;

    case "create_task":
      data = await service.createTask({
        miniGoalId: text(args.miniGoalId) ?? "",
        name: text(args.name) ?? "Untitled task",
        description: text(args.description),
        owner: text(args.owner) === "heisenberg" ? "heisenberg" : "user",
        weight: numberValue(args.weight) ?? 10,
        difficulty: numberValue(args.difficulty),
        estimatedMinutes: numberValue(args.estimatedMinutes),
        deadline: text(args.deadline),
      });
      objectType = "task";
      break;

    case "create_research_project":
      data = await service.createResearchProject({
        title: text(args.title) ?? "Untitled research",
        description: text(args.description),
        goalId: text(args.goalId),
        taskId: text(args.taskId),
        ideaId: text(args.ideaId),
        problemId: text(args.problemId),
        decisionId: text(args.decisionId),
      });
      objectType = "research";
      await enqueueResearchJob({
        researchId: data.id,
        title: data.title,
        objective: data.description || data.title,
      });
      break;

    case "add_research_finding":
      data = await service.addResearchFinding({
        researchId: text(args.researchId) ?? "",
        title: text(args.title) ?? "Finding",
        content: text(args.content) ?? "",
        evidenceType: (text(args.evidenceType) as any) ?? "interpretation",
        confidence: numberValue(args.confidence),
        sourceIds: Array.isArray(args.sourceIds) ? args.sourceIds.filter((x): x is string => typeof x === "string") : undefined,
      });
      objectType = "research_finding";
      break;

    case "create_decision":
      data = await service.createDecision({
        title: text(args.title) ?? "Decision",
        description: text(args.description) ?? "",
        goalId: text(args.goalId),
        taskId: text(args.taskId),
        researchId: text(args.researchId),
        options: Array.isArray(args.options) ? args.options.filter((x): x is string => typeof x === "string") : undefined,
        selectedOption: text(args.selectedOption),
        reasoning: text(args.reasoning),
        expectedOutcome: text(args.expectedOutcome),
        uncertainty: text(args.uncertainty),
      });
      objectType = "decision";
      break;

    case "create_memory":
      data = await service.createMemory({
        scope: (text(args.scope) as any) ?? "global",
        goalId: text(args.goalId),
        title: text(args.title) ?? "Memory",
        content: text(args.content) ?? "",
        strength: (text(args.strength) as any) ?? "medium",
        confidence: numberValue(args.confidence),
      });
      objectType = "memory";
      break;

    case "create_notification":
      data = await service.createNotification({
        title: text(args.title) ?? "Heisenberg update",
        message: text(args.message) ?? "",
        channel: (text(args.channel) as any) ?? "in_app",
        priority: (text(args.priority) as any) ?? "normal",
        scheduledAt: text(args.scheduledAt),
        goalId: text(args.goalId),
        taskId: text(args.taskId),
      });
      objectType = "notification";
      break;

    case "set_ui_preference":
      data = await service.setSetting(`ui.${text(args.key) ?? "unknown"}`, JSON.stringify(args.value ?? null));
      objectType = "setting";
      break;

    case "update_goal":
      data = await service.updateGoal(text(args.goalId) ?? "", (args.changes ?? {}) as any);
      objectType = "goal";
      break;

    case "start_task":
      data = await service.startTask(text(args.taskId) ?? "");
      objectType = "task";
      break;

    case "block_task":
      data = await service.blockTask(text(args.taskId) ?? "", text(args.reason) ?? "Blocked by Heisenberg");
      objectType = "task";
      break;

    default:
      throw new Error(`Action "${action.action}" is not wired into the execution engine yet.`);
  }

  if (action.alias && data?.id) aliases.set(action.alias, data.id);

  return {
    action: action.action,
    alias: action.alias,
    status: "executed",
    objectType,
    objectId: data?.id,
    message: `${action.action} executed successfully.`,
    data,
  };
}

export async function executeHeisenbergActions(actions: HeisenbergAction[]): Promise<HeisenbergActionResult[]> {
  const aliases: AliasMap = new Map();
  const results: HeisenbergActionResult[] = [];

  for (const action of actions.slice(0, 60)) {
    const permission = evaluateAIActionPermission(action.action);
    let result: HeisenbergActionResult;

    if (permission.decision === "deny") {
      result = { action: action.action, alias: action.alias, status: "denied", message: permission.reason };
    } else if (permission.decision === "require_strong_approval") {
      const approval = await service.createApproval({
        type: approvalType(action.action),
        title: `Owner authorization: ${action.action}`,
        description: action.reason ?? `Professor Heisenberg requests authorization to execute ${action.action}.`,
        proposedChange: JSON.stringify(action),
        impact: permission.reason,
        reversible: permission.reversible,
      });
      result = { action: action.action, alias: action.alias, status: "approval_required", approvalId: approval.id, message: "Owner Golden Key authorization is required before this action can execute." };
    } else {
      try {
        result = await executeAllowed(action, aliases);
      } catch (error) {
        result = { action: action.action, alias: action.alias, status: "failed", message: error instanceof Error ? error.message : "Unknown action execution failure." };
      }
    }

    await audit(result, action.reason);
    results.push(result);
  }

  return results;
}

export function extractActionEnvelope(raw: string): { message: string; actions: HeisenbergAction[] } {
  const match = raw.match(/<heisenberg_actions>([\s\S]*?)<\/heisenberg_actions>/i);
  if (!match) return { message: raw.trim(), actions: [] };

  let actions: HeisenbergAction[] = [];
  try {
    const parsed = JSON.parse(match[1].trim());
    actions = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.actions) ? parsed.actions : [];
  } catch {
    actions = [];
  }

  return { message: raw.replace(match[0], "").trim(), actions };
}
