const enums: Record<string, Record<string, string[]>> = {
  createGoal: { priority: ["low", "medium", "high", "critical"] },
  updateGoal: { priority: ["low", "medium", "high", "critical"] },
  createTask: { owner: ["user", "heisenberg"] },
  addProof: { type: ["file", "image", "document", "screenshot", "link", "text", "other"] },
  createMemory: { scope: ["global", "goal", "cross_goal"], strength: ["weak", "moderate", "strong", "core"] },
  createPattern: { status: ["hypothesis", "supported", "confirmed", "disputed", "inactive"], polarity: ["positive", "negative", "neutral"], evidenceLevel: ["fact", "hypothesis", "unknown"] },
  createNotification: { channel: ["in_app"], priority: ["low", "normal", "high", "critical"] },
  addResearchFinding: { evidenceType: ["fact", "assumption", "estimate", "interpretation", "uncertain", "conflicting_evidence"] },
  captureInboxItem: { type: ["idea", "task", "activity", "note", "reminder", "thought"] },
  createApproval: { type: ["meaningful_change", "major_structural_change", "external_disclosure", "security_change", "destructive_action", "automation_change", "memory_change", "research_impact", "other"] },
};
export function invalidServiceInput(method: string, args: unknown[]): string | undefined {
  const value = method === "updateGoal" ? args[1] : args[0];
  if ((method.startsWith("create") || method === "captureInboxItem" || method === "addProof" || method === "addResearchFinding") && (!value || typeof value !== "object" || Array.isArray(value))) return "Expected an input object.";
  const config = enums[method];
  if (config && value && typeof value === "object") {
    for (const [key, allowed] of Object.entries(config)) {
      const candidate = (value as Record<string, unknown>)[key];
      if (candidate !== undefined && (typeof candidate !== "string" || !allowed.includes(candidate))) return `Invalid ${key}.`;
    }
  }
  if (method === "decideApproval" && !["approved", "rejected"].includes(String(args[1]))) return "Invalid approval status.";
  if (method === "changeTaskStatus" && !["not_started", "in_progress", "blocked", "completed", "skipped", "cancelled"].includes(String(args[1]))) return "Invalid task status.";
  if (method === "updateIdeaStatus" && !["new", "considered", "promising", "ready_for_goal", "on_hold", "expired", "converted", "archived"].includes(String(args[1]))) return "Invalid idea status.";
}
