import { randomUUID } from "node:crypto";
import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService, ValidationError, NotFoundError, ConflictError } from "@/application/heisenbergService";
import type { HeisenbergActionResult } from "@/ai/actionEngine";
import { requireAccountContext } from "@/lib/accounts/context";
const service = new HeisenbergService(repository);

export type ChatMessage = {
  id: string; role: "user" | "assistant"; content: string; createdAt: string;
  status: "pending" | "sent" | "failed"; actions?: HeisenbergActionResult[];
  source?: "web" | "telegram";
  proactive?: { topic: string; urgency: "normal" | "urgent"; anchor?: string };
};
export type Conversation = { id: string; title: string; createdAt: string; updatedAt: string; messages: ChatMessage[] };
function key(id: string) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw new ValidationError("Invalid conversation ID.");
  return `private.chat.${id}`;
}
export async function getConversation(id: string): Promise<Conversation> {
  const record = await service.getSetting(key(id));
  if (!record) throw new NotFoundError("Conversation not found.");
  return JSON.parse(record.value) as Conversation;
}
async function save(thread: Conversation) {
  thread.updatedAt = new Date().toISOString();
  await service.setSetting(key(thread.id), JSON.stringify(thread));
}
export async function listConversations() {
  return (await service.listSettings()).filter(record => record.key.startsWith("private.chat."))
    .map(record => { const thread = JSON.parse(record.value) as Conversation; return { id: thread.id, title: thread.title, updatedAt: thread.updatedAt }; })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function createConversation(title = "New conversation") {
  if (typeof title !== "string" || title.length > 100) throw new ValidationError("Invalid title.");
  return repository.runTransaction!(async () => {
    if ((await listConversations()).length >= 100) throw new ValidationError("Conversation limit reached. History is preserved.");
    const now = new Date().toISOString();
    const thread: Conversation = { id: randomUUID(), title: title.trim() || "New conversation", createdAt: now, updatedAt: now, messages: [] };
    await save(thread); return thread;
  });
}
export async function beginMessage(id: string, requestId: string, content: string) {
  if (!/^[a-f0-9-]{36}$/i.test(requestId) || !content.trim() || content.length > 8000) throw new ValidationError("Invalid message or request ID (maximum 8,000 characters).");
  return repository.runTransaction!(async () => {
    const thread = await getConversation(id);
    const previous = thread.messages.find(message => message.id === requestId);
    if (previous && previous.content !== content) throw new ConflictError("Request ID was already used for another message.");
    const reply = thread.messages.find(message => message.id === `${requestId}:reply`);
    if (reply) return { thread, reply };
    if(requireAccountContext().actor==="cloud")for(const message of thread.messages)if(message.status==="pending"&&message.source==="telegram"&&message.id!==requestId)message.status="failed";
    if (thread.messages.some(message => message.status === "pending" && Date.now() - Date.parse(message.createdAt) < 120000)) throw new ConflictError("This conversation is still processing. Try again shortly.");
    if (!previous && thread.messages.length >= 1200) throw new ValidationError("Start a new conversation. Existing messages are preserved.");
    if (previous) { previous.status = "pending"; previous.createdAt = new Date().toISOString(); }
    else thread.messages.push({ id: requestId, role: "user", content, createdAt: new Date().toISOString(), status: "pending", source: requireAccountContext().actor === "cloud" ? "telegram" : "web" });
    if (thread.title === "New conversation") thread.title = content.slice(0, 65);
    await save(thread); return { thread, reply: undefined };
  });
}
export async function finishMessage(id: string, requestId: string, result?: { message: string; actions?: HeisenbergActionResult[] }) {
  return repository.runTransaction!(async () => {
    const thread = await getConversation(id);
    const user = thread.messages.find(message => message.id === requestId);
    if (!user) throw new NotFoundError("Message not found.");
    if (thread.messages.some(message => message.id === `${requestId}:reply`)) return thread;
    user.status = result ? "sent" : "failed";
    if (result) thread.messages.push({ id: `${requestId}:reply`, role: "assistant", content: result.message,
      actions: result.actions, createdAt: new Date().toISOString(), status: "sent" });
    await save(thread); return thread;
  });
}
