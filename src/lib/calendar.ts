export type WorkspaceRecord = {
  id: string;
  name?: string;
  title?: string;
  status?: string;
  weight?: number;
  pressure?: number;
  createdAt?: string;
  [key: string]: unknown;
};
export type WorkspaceMini = WorkspaceRecord & { tasks: WorkspaceRecord[] };
export type WorkspaceGoal = WorkspaceRecord & { miniGoals: WorkspaceMini[] };
export type CalendarCategory =
  | "Goal"
  | "Milestone"
  | "Task"
  | "Research"
  | "Decision"
  | "Report";
export type CalendarEntry = {
  id: string;
  label: string;
  date: string;
  timestamp: string;
  category: CalendarCategory;
  goalId?: string;
  anchor: string;
  section: "goals" | "research" | "decisions" | "reports";
  kind: string;
};
export function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function calendarDate(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
}
export function buildCalendarEntries(
  goals: WorkspaceGoal[],
  research: WorkspaceRecord[],
  decisions: WorkspaceRecord[] = [],
  reports: WorkspaceRecord[] = [],
): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  function add(
    item: WorkspaceRecord,
    category: CalendarCategory,
    anchor: string,
    goalId?: string,
    section: CalendarEntry["section"] = "goals",
  ) {
    for (const [field, kind] of [
      ["createdAt", "created"],
      ["startedAt", "started"],
      ["completedAt", "completed"],
      ["deadline", "deadline"],
      ["targetDate", "deadline"],
      ["decidedAt", "decided"],
      ["resolvedAt", "resolved"],
      ["savedAt", "saved"],
    ]) {
      const value = item[field];
      if (typeof value !== "string" || !value) continue;
      const date = calendarDate(value);
      if (!Number.isFinite(date.getTime())) continue;
      // A deadline alias may appear in legacy records. Render it once.
      if (
        entries.some(
          (e) =>
            e.id.startsWith(`${category}-${item.id}-`) &&
            e.kind === kind &&
            e.timestamp === value,
        )
      )
        continue;
      entries.push({
        id: `${category}-${item.id}-${field}`,
        label: `${category} ${kind} · ${item.name || item.title || "Untitled"}`,
        date: localDateKey(date),
        timestamp: value,
        category,
        anchor,
        goalId,
        section,
        kind,
      });
    }
  }
  for (const goal of goals) {
    add(goal, "Goal", `goal-${goal.id}`, goal.id);
    for (const mini of goal.miniGoals) {
      add(mini, "Milestone", `milestone-${mini.id}`, goal.id);
      for (const task of mini.tasks)
        add(task, "Task", `task-${task.id}`, goal.id);
    }
  }
  research.forEach((item) =>
    add(item, "Research", `research-${item.id}`, undefined, "research"),
  );
  decisions.forEach((item) =>
    add(item, "Decision", `decision-${item.id}`, undefined, "decisions"),
  );
  reports.forEach((item) =>
    add(item, "Report", `report-${item.id}`, undefined, "reports"),
  );
  return entries.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.timestamp.localeCompare(b.timestamp),
  );
}
