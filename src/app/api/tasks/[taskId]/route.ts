import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { apiError, jsonBody, optionalText } from "@/lib/api";
const service = new HeisenbergService(repository);
type Context = { params: Promise<{ taskId: string }> };
async function PATCHHandler(request: Request, context: Context) {
  try {
    const { taskId } = await context.params;
    const body = await jsonBody(request);
    if (body.reopen === true) return NextResponse.json(await service.changeTaskStatus(taskId, "not_started"));
    if (body.weight !== undefined && (typeof body.weight !== "number" || !Number.isFinite(body.weight) || body.weight <= 0)) throw new ValidationError("Weight must be positive.");
    return NextResponse.json(await service.updateTask(taskId, {
      name: optionalText(body.name, 300), description: optionalText(body.description),
      deadline: optionalText(body.deadline), weight: body.weight as number | undefined,
    }));
  } catch (error) { return apiError(error); }
}

export const PATCH = withAccount(PATCHHandler);
