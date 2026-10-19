import { repository } from "@/infrastructure/jsonFileRepository";
import {
  HeisenbergService,
  ValidationError,
  NotFoundError,
  ConflictError,
} from "@/application/heisenbergService";
import { validateAction } from "@/ai/contracts";
const service = new HeisenbergService(repository);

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
      if (action.action === "delete_data") {
        if (typeof action.args?.scopeDigest !== "string")
          throw new ValidationError("Deletion approval has no verified scope.");
        await repository.deleteContent(
          String(action.args.objectType),
          String(action.args.objectId),
          action.args.scopeDigest,
        );
      } else {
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
      }
    }
    const resolved = await service.decideApproval(id, status, reason);
    const updated = await repository.updateApproval({
      ...resolved,
      expiresAt,
      executedAt: status === "approved" ? new Date().toISOString() : undefined,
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
