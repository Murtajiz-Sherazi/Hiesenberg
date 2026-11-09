import { repository } from "@/infrastructure/jsonFileRepository";
import {
  HeisenbergService,
  ValidationError,
  NotFoundError,
  ConflictError,
} from "@/application/heisenbergService";
import { validateAction } from "@/ai/contracts";
import { executeApprovedRecordAction } from "@/ai/actionEngine";
import { evaluateAIActionPermission } from "@/ai/permissions";
import { hasCapability, requireAccountContext } from "@/lib/accounts/context";
const service = new HeisenbergService(repository);

async function approvedReferences(value: unknown): Promise<unknown> {
  if (typeof value === "string" && value.startsWith("$approval:")) {
    const parent = await repository.getApproval(value.slice(10));
    if (parent?.status !== "approved" || !parent.executedAt || !parent.executionObjectId) throw new ValidationError("Approve the parent proposal first. No changes executed.");
    return parent.executionObjectId;
  }
  if (Array.isArray(value)) return Promise.all(value.map(approvedReferences));
  if (value && typeof value === "object") return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k,v]) => [k,await approvedReferences(v)])));
  return value;
}

export async function decideProtectedAction(
  id: string,
  status: "approved" | "rejected",
  reason?: string,
) {
  return repository.runTransaction!(async () => {
    const approval = await repository.getApproval(id);
    if (!approval) throw new NotFoundError("Approval not found.");
    if (approval.status !== "pending")
      throw new ConflictError("Approval is already resolved.");
    const expiresAt =
      approval.expiresAt ??
      new Date(Date.parse(approval.createdAt) + 15 * 60000).toISOString();
    if (Date.parse(expiresAt) <= Date.now()) {
      return repository.updateApproval({
        ...approval,
        expiresAt,
        status: "expired",
      });
    }
    let executionObjectId: string | undefined;
    if (status === "approved") {
      let action: unknown;
      try {
        action = JSON.parse(approval.proposedChange);
      } catch {
        throw new ValidationError(
          "This approval does not contain an executable action.",
        );
      }
      validateAction(action);
      action.args = await approvedReferences(action.args ?? {}) as Record<string, unknown>;
      if (requireAccountContext().actor === "cloud" || !hasCapability("professor.actions")) throw new ValidationError("Approve record changes in the authenticated website.");
      const target = String(action.args?.objectType ?? action.action);
      if (!hasCapability(/memory/.test(target) ? "memory.write" : /research/.test(target) ? "research.execute" : "goals.write") || /"(?:deadline|targetDate)"\s*:/.test(JSON.stringify(action.args ?? {})) && !hasCapability("calendar.write")) throw new ValidationError("This account cannot execute this proposal.");
      if (evaluateAIActionPermission(action.action).decision === "deny") throw new ValidationError("This operation is forbidden.");
      if (action.action === "delete_data") {
        if (typeof action.args?.scopeDigest !== "string")
          throw new ValidationError("Deletion approval has no verified scope.");
        await repository.deleteContent(
          String(action.args.objectType),
          String(action.args.objectId),
          action.args.scopeDigest,
        );
      } else if (["complete_goal", "reopen_goal", "put_goal_on_hold", "resume_goal"].includes(action.action)) {
        const goalId = action.args?.goalId;
        if (typeof goalId !== "string")
          throw new ValidationError("Missing goal ID.");
        switch (action.action) {
          case "complete_goal":
            await service.completeGoal(goalId);
            break;
          case "reopen_goal":
            await service.reopenGoal(goalId);
            break;
          case "put_goal_on_hold":
            await service.putGoalOnHold(goalId);
            break;
          case "resume_goal":
            await service.resumeGoal(goalId);
            break;
          default:
            throw new ValidationError(
              "This protected operation is unavailable. Nothing was executed.",
            );
        }
      } else {
        if (JSON.stringify(action.args ?? {}).includes('"$')) throw new ValidationError("Approve the parent record first, then request a proposal using its saved ID.");
        executionObjectId = (await executeApprovedRecordAction(action, new Map())).objectId;
      }
    }
    const resolved = await service.decideApproval(id, status, reason);
    const updated = await repository.updateApproval({
      ...resolved,
      expiresAt,
      executedAt: status === "approved" ? new Date().toISOString() : undefined,
      executionObjectId,
    });
    await service.recordAuditEvent({
      type: "approval_decided",
      actor: "owner",
      objectType: "approval",
      objectId: id,
      authorization: "golden_key_step_up",
      result: status === "approved" ? "executed" : "rejected",
    });
    return updated;
  });
}
