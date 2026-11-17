import { chatWithProfessorHeisenberg } from "@/ai/openaiClient";
import { beginMessage, finishMessage } from "@/application/conversations";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { reserveAICall } from "@/application/aiBudget";
import { withMemoryOrigin } from "@/lib/accounts/memoryOrigin";
import { applyConversationApproval } from "@/application/conversationApprovals";
import { requireAccountContext, hasCapability } from "@/lib/accounts/context";
import { saveDialogueNotes, continuityForTurn } from "@/application/dialogueMemory";

export type ProfessorPhase = "saving" | "retrieving" | "thinking" | "confirming" | "saved";
export type ProfessorMessageInput = {
  threadId: string;
  requestId: string;
  message: string;
  goalId?: string;
  mode?: "fast" | "balanced" | "deep";
};
const service = new HeisenbergService(repository);

// Both web and trusted cloud adapters enter the same account context before calling this service.
// Transport adapters never own separate prompts, memory or action execution paths.
export async function processProfessorMessage(
  input: ProfessorMessageInput,
  progress: (phase: ProfessorPhase) => void = () => {},
) {
  if (!input || typeof input.threadId !== "string" || typeof input.requestId !== "string" || typeof input.message !== "string") {
    throw new ValidationError("Conversation, request ID and message are required.");
  }
  if (input.mode !== undefined && !["fast", "balanced", "deep"].includes(input.mode)) throw new ValidationError("Invalid response mode.");
  let began = false;
  try {
    progress("saving");
    const { thread, reply } = await beginMessage(input.threadId, input.requestId, input.message);
    if (reply) return { message: reply.content, actions: reply.actions, thread, replayed: true };
    began = true;
    progress("retrieving");
    const executionId = `${input.threadId}-${input.requestId}`;
    const decision=await applyConversationApproval(input.threadId,input.requestId,input.message);
    if(decision){const updated=await finishMessage(input.threadId,input.requestId,decision);return {...decision,thread:updated,replayed:false};}
    const saved = await service.getSetting(`private.actions.${executionId}`);
    const previousActions = saved ? JSON.parse(saved.value) : undefined;
    if (!previousActions) await reserveAICall("chat");
    progress("thinking");
    const result = previousActions ? {
      message: previousActions.map((action: { status: string; action: string; message: string }) => `${action.status}: ${action.action} — ${action.message}`).join("\n\n"),
      actions: previousActions,
    } : await withMemoryOrigin({kind:"conversation",threadId:input.threadId,messageId:input.requestId},()=>chatWithProfessorHeisenberg({
      message: input.message,
      history: thread.messages.filter(message => message.id !== input.requestId && message.status === "sent"),
      goalId: input.goalId,
      executionId,
      mode: input.mode,
      conversationProposals: hasCapability("professor.actions") && requireAccountContext().account.account_type!=="DEMO",
    }));
    progress("confirming");
    const updated = await repository.runTransaction!(async()=>{
      const notes=continuityForTurn(input.message,"continuity" in result&&Array.isArray(result.continuity)?result.continuity:[],input.requestId);
      await saveDialogueNotes(input.threadId,input.requestId,notes);
      return finishMessage(input.threadId, input.requestId, result);
    });
    progress("saved");
    return { ...result, thread: updated, replayed: false };
  } catch (error) {
    if (began) { try { await finishMessage(input.threadId, input.requestId); } catch { /* Preserve ambiguous pending work for recovery. */ } }
    throw error;
  }
}
