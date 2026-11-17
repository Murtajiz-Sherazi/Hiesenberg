import { requireAccountContext, hasCapability } from "@/lib/accounts/context";
import { createHash } from "node:crypto";
import { memoryOrigin } from "@/lib/accounts/memoryOrigin";
import type { Capability } from "@/domain/accounts";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { evaluateAIActionPermission } from "@/ai/permissions";
import { enqueueResearchJob } from "@/ai/autonomyJobs";
import { validateAction } from "@/ai/contracts";
import { researchReport } from "@/application/researchReports";
import { exclusionsFrom, memoryExcluded, memoryForContext } from "@/domain/memoryKnowledge";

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
  proposalDigest?: string;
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

export async function executeApprovedRecordAction(action: HeisenbergAction, aliases: AliasMap): Promise<HeisenbergActionResult> {
  const args = resolve(action.args ?? {}, aliases) as Record<string, unknown>;
  let data: any;
  let objectType: string | undefined;

  switch (action.action) {
    case "list_research": data = await repository.listResearchProjects(); break;
    case "create_pattern": data = await service.createPattern({ title: text(args.title) ?? "", description: text(args.description) ?? "", polarity:"neutral", evidenceLevel:"hypothesis", confidence:numberValue(args.confidence) }); objectType="pattern"; break;
    case "get_research_report": data = await researchReport(text(args.researchId) ?? ""); break;
    case "list_goals": data = await service.listGoals(); break;
    case "update_mini_goal": data = await service.updateMiniGoal(text(args.miniGoalId) ?? "", args.changes as Parameters<HeisenbergService["updateMiniGoal"]>[1]); objectType = "mini_goal"; break;
    case "get_goal": data = await service.getGoal(text(args.goalId) ?? ""); break;
    case "get_goal_progress": data = await service.getGoalProgressSummary(text(args.goalId) ?? ""); break;
    case "get_goal_accountability": data = await service.getGoalAccountability(text(args.goalId) ?? ""); break;
    case "list_mini_goals": data = await service.listMiniGoals(text(args.goalId) ?? ""); break;
    case "list_tasks": data = await service.listTasksByGoal(text(args.goalId) ?? ""); break;
    case "list_ideas": data = await service.listIdeas(); break;
    case "list_memory": { const exclusions=exclusionsFrom(await service.listSettings());data=(await service.listMemories()).filter(m=>!memoryExcluded(m,exclusions)).map(memoryForContext);break; }
    case "list_patterns": data = await service.listPatterns(); break;
    case "list_pending_approvals": data = await service.listPendingApprovals(); break;
    case "list_notifications": data = await service.listNotifications(); break;
    case "complete_task": data = await service.completeTask(text(args.taskId) ?? ""); objectType = "task"; break;
    case "update_task": data = await service.updateTask(text(args.taskId) ?? "", args.changes as Parameters<HeisenbergService["updateTask"]>[1]); objectType = "task"; break;
    case "create_idea": data = await service.createIdea({ name: text(args.name) ?? "", description: text(args.description) }); objectType = "idea"; break;
    case "capture_inbox_item": data = await service.captureInboxItem({ title: text(args.title) ?? "", content: text(args.content), type: "thought", source: "professor" }); objectType = "inbox"; break;
    case "add_research_source": data = await service.addResearchSource({ researchId: text(args.researchId) ?? "", title: text(args.title) ?? "", url: text(args.url), notes: text(args.notes) }); objectType = "research_source"; break;
    case "complete_research_project": data = await service.completeResearchProject(text(args.researchId) ?? "", { conclusion: text(args.conclusion), uncertainty: text(args.uncertainty) }); objectType = "research"; break;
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
        strength: (text(args.strength) as any) ?? "moderate",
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
      if (args.key !== "professor.name" || typeof args.value !== "string" || !args.value.trim() || args.value.length > 60) throw new Error("Only the assistant display name is currently supported (1–60 characters).");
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

export async function executeHeisenbergActions(actions: HeisenbergAction[], executionId?: string, allowedMutations?: ReadonlySet<string>): Promise<HeisenbergActionResult[]> {
  if (executionId) {
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(executionId)) throw new Error("Invalid execution ID.");
    return repository.runTransaction!(async () => {
      const key = `private.actions.${executionId}`;
      const previous = await service.getSetting(key);
      if (previous) return JSON.parse(previous.value) as HeisenbergActionResult[];
      const results = await executeHeisenbergActions(actions, undefined, allowedMutations);
      await service.setSetting(key, JSON.stringify(results));
      return results;
    });
  }
  const aliases: AliasMap = new Map();
  const results: HeisenbergActionResult[] = [];

  if (!Array.isArray(actions) || actions.length > 12) throw new Error("At most 12 actions may execute per request.");
  const seen = new Map<string, HeisenbergActionResult>();
  for (const action of actions) {
    try { validateAction(action); } catch (error) {
      results.push({ action: typeof action?.action === "string" ? action.action : "invalid", status: "denied", message: error instanceof Error ? error.message : "Invalid action." });
      continue;
    }
    const context=requireAccountContext();
    const read=/^(list_|get_)/.test(action.action);
    if (!read && allowedMutations !== undefined && !allowedMutations.has(action.action)) {
      results.push({action:action.action,status:"denied",message:"This message did not request that type of record change."});continue;
    }
    const target=String(action.args?.objectType??action.action);
    const capability: Capability = /memory/.test(target) ? (read?"memory.read":"memory.write") : /research/.test(target) ? (read?"research.read":"research.execute") : /report/.test(target) ? "reports.read" : read?"goals.read":"goals.write";
    if(context.account.account_type==="DEMO" || /"(?:deadline|targetDate)"\s*:/.test(JSON.stringify(action.args??{})) && !hasCapability("calendar.write") || !hasCapability(capability) || !read && !hasCapability("professor.actions")) {
      results.push({action:action.action,status:"denied",message:"This account does not have permission for this action."});continue;
    }
    const fingerprint = JSON.stringify([action.action, action.args ?? {}]);
    const previous = seen.get(fingerprint);
    if (previous) {
      if (action.alias && previous.objectId) aliases.set(action.alias, previous.objectId);
      else if (action.alias && previous.approvalId) aliases.set(action.alias, `$approval:${previous.approvalId}`);
      results.push({ ...previous, alias: action.alias });
      continue;
    }
    const permission = evaluateAIActionPermission(action.action);
    let result: HeisenbergActionResult;

    if (permission.decision === "deny") {
      result = { action: action.action, alias: action.alias, status: "denied", message: permission.reason };
    } else if (permission.decision === "require_strong_approval" || permission.decision === "require_approval") {
      const resolvedArgs = resolve(action.args ?? {}, aliases) as Record<string, unknown>;
      let deletion: Awaited<ReturnType<typeof repository.getDeletionPlan>> | undefined;
      if (action.action === "delete_data") {
        try { deletion = await repository.getDeletionPlan(String(resolvedArgs.objectType), String(resolvedArgs.objectId)); }
        catch (error) { results.push({ action: action.action, status: "failed", message: error instanceof Error ? error.message : "Invalid deletion target." }); continue; }
      }
      const approval = await service.createApproval({
        type: approvalType(action.action),
        title: `Owner authorization: ${action.action}`,
        description: action.reason ?? `Professor Heisenberg requests authorization to execute ${action.action}.`,
        proposedChange: JSON.stringify({ ...action, args: { ...resolvedArgs, ...(deletion ? { scopeDigest: deletion.digest } : {}) } }),
        impact: deletion ? `Permanently deletes the target and linked content: ${JSON.stringify(deletion.counts)}. A changed scope requires a new approval.` : permission.reason,
        reversible: permission.reversible,
      });
      const origin=memoryOrigin();
      if(origin?.threadId&&origin.messageId)await repository.updateApproval({...approval,conversationId:origin.threadId,proposalMessageId:origin.messageId});
      if (action.alias) aliases.set(action.alias, `$approval:${approval.id}`);
      result = { action: action.action, alias: action.alias, status: "approval_required", approvalId: approval.id, proposalDigest:createHash("sha256").update(approval.proposedChange).digest("hex"), data:{proposal:JSON.parse(approval.proposedChange)}, message: permission.risk==="low" ? "Proposal only; no record change executed. Reply ‘yes, save it’ to approve these exact ordinary changes, or ‘no’ to reject them." : "This proposal requires stronger verification in Professor → Approvals. Never send your Golden Key in chat." };
    } else {
      try {
        result = await repository.runTransaction!(() => executeApprovedRecordAction(action, aliases), true);
      } catch (error) {
        result = { action: action.action, alias: action.alias, status: "failed", message: error instanceof Error ? error.message : "Unknown action execution failure." };
      }
    }

    await audit(result, action.reason);
    seen.set(fingerprint, result);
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
    if (actions.length > 12) throw new Error("Too many actions.");
    for (const action of actions) validateAction(action);
  } catch {
    throw new ValidationError("Professor returned an invalid or unavailable action proposal; no actions executed. Your message is saved for retry.");
  }

  return { message: raw.replace(match[0], "").trim(), actions };
}
