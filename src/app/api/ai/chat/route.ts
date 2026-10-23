import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { chatWithProfessorHeisenberg } from "@/ai/openaiClient";
import { beginMessage, finishMessage } from "@/application/conversations";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { apiError, jsonBody } from "@/lib/api";
import { reserveAICall } from "@/application/aiBudget";
export const runtime = "nodejs";
export const maxDuration = 60;
const service = new HeisenbergService(repository);

async function POSTHandler(request: Request) {
  let threadId: string | undefined;
  let requestId: string | undefined;
  let began = false;
  try {
    const body = await jsonBody(request);
    if(body.mode!==undefined&&(typeof body.mode!=="string"||!["fast","balanced","deep"].includes(body.mode))) throw new ValidationError("Invalid response mode.");
    if (typeof body.threadId !== "string" || typeof body.requestId !== "string" || typeof body.message !== "string") throw new ValidationError("Conversation, request ID and message are required.");
    threadId = body.threadId; requestId = body.requestId;
    const { thread, reply } = await beginMessage(threadId, requestId, body.message);
    if (reply) return NextResponse.json({ message: reply.content, actions: reply.actions, thread });
    began = true;
    const executionId = `${threadId}-${requestId}`;
    const saved = await service.getSetting(`private.actions.${executionId}`);
    const previousActions = saved ? JSON.parse(saved.value) : undefined;
    if (!previousActions) await reserveAICall("chat");
    const result = previousActions ? {
      message: previousActions.map((action: { status: string; action: string; message: string }) => `${action.status}: ${action.action} — ${action.message}`).join("\n\n"), actions: previousActions,
    } : await chatWithProfessorHeisenberg({ message: body.message,
      history: thread.messages.filter(message => message.id !== requestId && message.status === "sent").slice(-20),
      goalId: typeof body.goalId === "string" ? body.goalId : undefined, executionId, mode:body.mode as "fast"|"balanced"|"deep"|undefined });
    const updated = await finishMessage(threadId, requestId, result);
    return NextResponse.json({ ...result, thread: updated });
  } catch (error) {
    if (began && threadId && requestId) { try { await finishMessage(threadId, requestId); } catch { /* Preserve pending request for recovery. */ } }
    return apiError(error);
  }
}

export const POST = withAccount(POSTHandler);
