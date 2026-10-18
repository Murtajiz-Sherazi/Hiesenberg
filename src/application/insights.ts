import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService, ValidationError } from "@/application/heisenbergService";
import { computeGoalProgress } from "@/domain/progressEngine";
const service = new HeisenbergService(repository);

export async function getInsights() {
  return repository.runTransaction!(async () => {
    const goals = await service.listGoals();
    const details = await Promise.all(goals.map(async goal => ({ goal, progress: await service.getGoalProgress(goal.id),
      accountability: await service.getGoalAccountability(goal.id), tasks: await service.listTasksByGoal(goal.id) })));
    const active = details.filter(item => item.goal.status === "active");
    const tasks = details.flatMap(item => item.tasks);
    const now = Date.now();
    const completedIn = (start: number, end: number) => tasks.filter(task => task.completedAt && Date.parse(task.completedAt) >= start && Date.parse(task.completedAt) < end).length;
    const lastWeek = completedIn(now - 7 * 86400000, now);
    const previousWeek = completedIn(now - 14 * 86400000, now - 7 * 86400000);
    const weights = { low: 1, medium: 2, high: 3, critical: 4 };
    const denominator = active.reduce((sum, item) => sum + (weights[item.goal.priority] || 2), 0);
    return { generatedAt: new Date().toISOString(), details, tasks,
      overallProgress: computeGoalProgress(active.flatMap(item => item.tasks)).progressPercent,
      overallPressure: denominator ? Math.round(active.reduce((sum, item) => sum + item.accountability.pressure * (weights[item.goal.priority] || 2), 0) / denominator) : 0,
      commitments: (await Promise.all(goals.map(goal => service.listGoalCommitments(goal.id)))).flat(),
      facts: { goals: goals.length, tasks: tasks.length, completed: tasks.filter(task => task.status === "completed").length,
        overdue: active.reduce((sum, item) => sum + item.progress.overdueTaskCount, 0),
        blocked: active.reduce((sum, item) => sum + item.progress.blockedTaskCount, 0) },
      caveat: "Pressure is an explainable heuristic, not a scientific measurement. Missing activity may reflect rest or unrecorded work.",
      baseline: { lastWeek, previousWeek, label: previousWeek === 0 ? "UNKNOWN: no recorded prior-week baseline." : `FACT: recorded completions changed by ${lastWeek - previousWeek} versus the previous seven days. This is not a diagnosis of motivation.` },
    };
  });
}

export async function saveMonthlyReport(period: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new ValidationError("Choose a month in YYYY-MM format.");
  return repository.runTransaction!(async () => {
    const insights = await getInsights();
    const inMonth = (date?: string) => date?.startsWith(period);
    const research = await repository.listResearchProjects();
    const decisions = await repository.listDecisions();
    const report = { period, savedAt: new Date().toISOString(),
      completedTasks: insights.tasks.filter(task => inMonth(task.completedAt)).map(task => ({ id: task.id, name: task.name, completedAt: task.completedAt })),
      commitments: insights.commitments.filter(item => inMonth(item.resolvedAt)),
      decisions: decisions.filter(item => inMonth(item.decidedAt) || inMonth(item.resolvedAt) || inMonth(item.createdAt)),
      research: research.filter(item => inMonth(item.completedAt)),
      progressSnapshot: insights.details.map(item => ({ name: item.goal.name, progress: item.progress.progressPercent })),
      nextPriorities: insights.details.filter(item => item.goal.status === "active").sort((a, b) => b.accountability.pressure - a.accountability.pressure).slice(0, 3).map(item => ({ name: item.goal.name, reasons: item.accountability.reasons })),
      limitations: "Completion counts use recorded timestamps; unrecorded historical activity is unknown. Goal progress is a snapshot at generation, not reconstructed month-end progress. Recommendations are rule-based, not AI findings.",
    };
    await service.setSetting(`private.report.${period}`, JSON.stringify(report));
    return report;
  });
}
export async function listMonthlyReports() {
  return (await service.listSettings()).filter(item => item.key.startsWith("private.report.")).map(item => JSON.parse(item.value) as Awaited<ReturnType<typeof saveMonthlyReport>>).sort((a, b) => b.period.localeCompare(a.period));
}

export async function dailyCheckIn() {
  return repository.runTransaction!(async () => {
    const preference = await service.getSetting("ui.timezone");
    let date: string;
    try { date = new Intl.DateTimeFormat("en-CA", { timeZone: preference?.value || "Asia/Dubai" }).format(new Date()); }
    catch { date = new Date().toISOString().slice(0, 10); }
    const key = `private.checkin.${date}`;
    const previous = await service.getSetting(key);
    if (previous) return { alreadyCreated: true };
    const { facts } = await getInsights();
    await service.createNotification({ title: `Daily check-in · ${date}`, message: `${facts.completed} completed tasks. ${facts.overdue} overdue and ${facts.blocked} blocked active tasks. Review Reality Check for context and choose the next useful action.`, channel: "in_app", priority: "normal" });
    await service.setSetting(key, "created");
    return { alreadyCreated: false };
  });
}
