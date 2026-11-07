import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService, NotFoundError } from "@/application/heisenbergService";
import { apiError, jsonBody, optionalText } from "@/lib/api";
import { withMemoryOrigin } from "@/lib/accounts/memoryOrigin";
import { MEMORY_KINDS, MEMORY_CERTAINTIES, MemoryPolicyError } from "@/domain/memoryKnowledge";
const service = new HeisenbergService(repository);
async function PATCHHandler(request: Request, context: { params: Promise<{ memoryId: string }> }) {
  try {
    const body = await jsonBody(request);
    const { memoryId } = await context.params;
    const result = await repository.runTransaction!(async () => {
      const memory = await repository.getMemory(memoryId);
      if (!memory) throw new NotFoundError("Memory not found.");
      if (body.expectedRevision !== (memory.knowledge?.revision || 1)) throw new MemoryPolicyError("This memory changed or needs refreshing. Reload it before saving a correction.");
      if (body.kind !== undefined && !MEMORY_KINDS.includes(body.kind as typeof MEMORY_KINDS[number])) throw new MemoryPolicyError("Invalid memory type.");
      if (body.certainty !== undefined && !MEMORY_CERTAINTIES.includes(body.certainty as typeof MEMORY_CERTAINTIES[number])) throw new MemoryPolicyError("Invalid memory certainty.");
      const knowledge = {version:1 as const,kind:memory.knowledge?.kind || "semantic" as const,certainty:memory.knowledge?.certainty || "unknown" as const,revision:memory.knowledge?.revision || 1,sources:memory.knowledge?.sources || [],history:memory.knowledge?.history || [],...(body.kind ? {kind:body.kind as typeof MEMORY_KINDS[number]} : {}),...(body.certainty ? {certainty:body.certainty as typeof MEMORY_CERTAINTIES[number]} : {})};
      const updated = await withMemoryOrigin({kind:"manual"},()=>repository.updateMemory({ ...memory, knowledge, title: optionalText(body.title, 300) || memory.title,
        content: optionalText(body.content, 4000) || memory.content, neverLearn: typeof body.neverLearn === "boolean" ? body.neverLearn : memory.neverLearn, updatedAt: new Date().toISOString() }));
      await service.recordAuditEvent({type:"memory_changed", actor:"owner", objectId:memoryId, objectType:"memory", result:"updated"});
      return updated;
    });
    return NextResponse.json(result);
  } catch (error) { return apiError(error); }
}

export const PATCH = withAccount(PATCHHandler);
