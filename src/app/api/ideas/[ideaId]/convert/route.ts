import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService, NotFoundError, ValidationError } from "@/application/heisenbergService";
import { apiError, jsonBody } from "@/lib/api";
const service = new HeisenbergService(repository);
async function POSTHandler(request: Request, context: { params: Promise<{ ideaId: string }> }) {
  try {
    const { ideaId } = await context.params;
    const body = await jsonBody(request);
    if (typeof body.firstAction !== "string" || !body.firstAction.trim() || body.firstAction.length > 300) throw new ValidationError("Name a meaningful first action.");
    const result = await repository.runTransaction!(async () => {
      const idea = await repository.getIdea(ideaId);
      if (!idea) throw new NotFoundError("Idea not found.");
      if (idea.convertedGoalId) return { goal: await service.getGoal(idea.convertedGoalId), alreadyConverted: true };
      const goal = await service.createGoal({ name: idea.name, description: idea.description, priority: "medium" });
      const mini = await service.createMiniGoal({ goalId: goal.id, name: "Initial evidence of action" });
      const deadline = new Date(Date.now() + 86400000).toISOString();
      await service.createTask({ miniGoalId: mini.id, name: body.firstAction as string, weight: 1, deadline });
      await repository.updateIdea({ ...idea, status: "converted", convertedGoalId: goal.id, initialActionDueAt: deadline, reviewAt: new Date(Date.now() + 3 * 86400000).toISOString(), updatedAt: new Date().toISOString() });
      await service.recordAuditEvent({type:"goal_created",actor:"owner",objectType:"goal",objectId:goal.id,result:"idea_converted"});
      return { goal, alreadyConverted: false };
    });
    return NextResponse.json(result);
  } catch (error) { return apiError(error); }
}

export const POST = withAccount(POSTHandler);
