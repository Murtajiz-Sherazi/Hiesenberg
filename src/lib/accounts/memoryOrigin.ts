import { AsyncLocalStorage } from "node:async_hooks";
import { requireAccountContext } from "@/lib/accounts/context";
type Origin = { accountId: string; kind: "conversation" | "manual"; threadId?: string; messageId?: string };
const origins = new AsyncLocalStorage<Origin>();
export function withMemoryOrigin<T>(origin: Omit<Origin,"accountId">, operation: () => T): T {
  return origins.run({ ...origin, accountId: requireAccountContext().account.id }, operation);
}
export function memoryOrigin() {
  const origin = origins.getStore();
  if (origin && origin.accountId !== requireAccountContext().account.id) throw Error("Memory origin account mismatch");
  return origin;
}
