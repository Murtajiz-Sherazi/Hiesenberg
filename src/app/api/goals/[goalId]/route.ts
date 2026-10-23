import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { apiError, jsonBody, optionalText } from "@/lib/api";
const service = new HeisenbergService(repository);
type Context = { params: Promise<{ goalId: string }> };
async function PATCHHandler(request: Request, context: Context) {
  try {
    const { goalId } = await context.params;
    const body = await jsonBody(request);
    const priority = body.priority;
    if (priority !== undefined && !["low", "medium", "high", "critical"].includes(String(priority))) throw new ValidationError("Invalid priority.");
    return NextResponse.json(await service.updateGoal(goalId, {
      name: optionalText(body.name, 300), description: optionalText(body.description),
      why: optionalText(body.why), targetDate: optionalText(body.targetDate),
      priority: priority as "low" | "medium" | "high" | "critical" | undefined,
    }));
  } catch (error) { return apiError(error); }
}

export const PATCH = withAccount(PATCHHandler);
