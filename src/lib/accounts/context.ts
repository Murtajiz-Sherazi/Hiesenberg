import { AsyncLocalStorage } from "node:async_hooks";
import type { Account, Capability } from "@/domain/accounts";
export interface AccountContext {
  actor?: "web" | "cloud";
  account: Account;
  sessionId: string;
  sessionDigest: string;
  // Scoped to one authenticated GET; never shared across accounts or requests.
  cacheWorkspaceReads?: boolean;
  workspaceRead?: Promise<unknown>;
}
const contexts = new AsyncLocalStorage<AccountContext>();
export function requireAccountContext(): AccountContext {
  const context = contexts.getStore();
  if (!context) throw new Error("Authenticated account context is required.");
  return context;
}
export function withAccountContext<T>(
  context: AccountContext,
  operation: () => T,
): T {
  return contexts.run(context, operation);
}
export function hasCapability(capability: Capability) {
  const { account } = requireAccountContext();
  return (
    account.account_type === "ADMIN" || account.permissions.includes(capability)
  );
}
export function requireCapability(capability: Capability) {
  if (!hasCapability(capability))
    throw new Error("This feature is not permitted for this account.");
}
