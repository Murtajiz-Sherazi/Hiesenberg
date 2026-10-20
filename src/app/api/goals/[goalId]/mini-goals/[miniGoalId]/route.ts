import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { apiError, jsonBody, optionalText } from "@/lib/api";
const service = new HeisenbergService(repository);
async function PATCHHandler(request: Request, context: { params: Promise<{ goalId: string; miniGoalId: string }> }) {
  try {
    const { goalId, miniGoalId } = await context.params;
    if ((await service.getMiniGoal(miniGoalId)).goalId !== goalId) throw new ValidationError("Milestone does not belong to this goal.");
    const body = await jsonBody(request);
    return NextResponse.json(await service.updateMiniGoal(miniGoalId, { name: optionalText(body.name, 300), description: optionalText(body.description), targetDate: optionalText(body.targetDate) }));
  } catch (error) { return apiError(error); }
}

export const PATCH = withAccount(PATCHHandler);
