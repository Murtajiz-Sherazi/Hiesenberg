import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService } from "@/application/heisenbergService";
const service = new HeisenbergService(repository);
export class AIBudgetError extends Error { constructor() { super("Daily AI budget reached. Try again tomorrow (UTC)."); } }
export async function reserveAICall(kind: "chat" | "research") {
  return repository.runTransaction!(async () => {
    const key = `private.ai.usage.${new Date().toISOString().slice(0, 10)}.${kind}`;
    const previous = await service.getSetting(key);
    const count = previous ? Number(previous.value) : 0;
    if (!Number.isInteger(count) || count < 0 || count >= (kind === "chat" ? 100 : 10)) throw new AIBudgetError();
    await service.setSetting(key, String(count + 1));
  });
}
