import type { Idea } from "./entities";
export function ideaLifecycle(idea: Pick<Idea, "createdAt" | "updatedAt" | "convertedGoalId"> & { status: string }, now = new Date(), holdDays = 7, warningDays = 3) {
  const elapsed = Math.max(0, (now.getTime() - Date.parse(idea.updatedAt || idea.createdAt)) / 86400000);
  if (idea.status === "archived" || idea.status === "expired") return { stage: idea.status, recommendation: "History is preserved. Restart deliberately if it matters again." };
  if (idea.convertedGoalId) return { stage: "converted", recommendation: "Follow the linked goal and its initial action deadline. Progress is tracked there." };
  if (idea.status === "on_hold") return { stage: "on hold", recommendation: "Resume deliberately when capacity returns." };
  if (elapsed >= holdDays + warningDays) return { stage: "inactive", recommendation: "The warning period has elapsed. Archive, mark expired, or restart this idea deliberately." };
  if (elapsed >= holdDays) return { stage: "warning", recommendation: `No recorded update for ${Math.floor(elapsed)} days. Put this on hold or take one meaningful action.` };
  if (elapsed >= 3) return { stage: "review due", recommendation: "Three-day review: is there evidence of action, or should the plan change?" };
  return { stage: "exploring", recommendation: "Clarify one useful next action. Converting to a goal creates an initial 24-hour commitment." };
}
