import { CAPABILITIES, DEFAULT_LIMITS } from "@/domain/accounts";
import { hashCredential } from "./goldenKeys";
import { demoState } from "@/application/demo";

export async function administrativePayload(
  operation: string,
  input: Record<string, unknown>,
  targetType?: "USER" | "DEMO",
) {
  if (operation === "create" && input.account_type === "DEMO") input = {
    ...input, notes: "", permissions: [],
    usage_limits: { ...DEFAULT_LIMITS, chat: 0, research: 0, jobs: 0, estimated_tokens: 0 },
  };
  if (
    ![
      "create",
      "update",
      "suspend",
      "reactivate",
      "revoke",
      "rotate",
      "reset",
      "reset_demo",
    ].includes(operation)
  )
    throw new Error("Invalid operation.");
  const result: Record<string, unknown> = {};
  if (operation === "create" || operation === "update") {
    if (
      typeof input.display_name !== "string" ||
      !input.display_name.trim() ||
      input.display_name.length > 80
    )
      throw new Error("Enter a name of 1–80 characters.");
    result.display_name = input.display_name.trim();
    if (typeof input.notes !== "string" || input.notes.length > 2000)
      throw new Error("Account notes must be at most 2,000 characters.");
    result.notes = input.notes;
    const requested = input.permissions;
    if (
      !Array.isArray(requested) ||
      requested.some((value) => !CAPABILITIES.includes(value))
    )
      throw new Error("Choose known feature permissions.");
    result.permissions = [...new Set(requested)];
    const limits = input.usage_limits as Record<string, unknown>;
    if (!limits || typeof limits !== "object")
      throw new Error("Usage limits are required.");
    result.usage_limits = Object.fromEntries(
      Object.keys(DEFAULT_LIMITS).map((key) => {
        const value = limits[key];
        if (
          typeof value !== "number" ||
          !Number.isSafeInteger(value) ||
          value < 0 ||
          value > 1000000000
        )
          throw new Error(
            "Limits must be integers between zero and one billion.",
          );
        return [key, value];
      }),
    );
  }
  if (operation === "create") {
    if (input.account_type !== "USER" && input.account_type !== "DEMO")
      throw new Error(
        "Only USER or the single shared DEMO can be provisioned.",
      );
    result.account_type = input.account_type;
    if (input.account_type === "DEMO") {
      result.seed = demoState();
      result.permissions = [
        "goals.read",
        "calendar.read",
        "research.read",
        "memory.read",
        "reports.read",
        "professor.chat",
      ];
    }
  }
  if (operation === "create" || operation === "rotate")
    result.credential = await hashCredential(input.chosenKey as string, operation==="create"&&input.account_type==="DEMO" || operation==="rotate"&&targetType==="DEMO" ? "DEMO" : "USER", input.acceptWeakKey === true);
  if (operation === "reset_demo") result.seed = demoState();
  return result;
}
