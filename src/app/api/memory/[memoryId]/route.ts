import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService, NotFoundError } from "@/application/heisenbergService";
import { apiError, jsonBody, optionalText } from "@/lib/api";
const service = new HeisenbergService(repository);
async function PATCHHandler(request: Request, context: { params: Promise<{ memoryId: string }> }) {
  try {
    const body = await jsonBody(request);
    const { memoryId } = await context.params;
    const result = await repository.runTransaction!(async () => {
      const memory = await repository.getMemory(memoryId);
      if (!memory) throw new NotFoundError("Memory not found.");
      const updated = await repository.updateMemory({ ...memory, title: optionalText(body.title, 300) || memory.title,
        content: optionalText(body.content, 4000) || memory.content, neverLearn: typeof body.neverLearn === "boolean" ? body.neverLearn : memory.neverLearn, updatedAt: new Date().toISOString() });
      await service.recordAuditEvent({type:"memory_changed", actor:"owner", objectId:memoryId, objectType:"memory", result:"updated"});
      return updated;
    });
    return NextResponse.json(result);
  } catch (error) { return apiError(error); }
}

export const PATCH = withAccount(PATCHHandler);
