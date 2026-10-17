import type {
  MiniGoal,
  Task,
  TaskStatus,
} from "./entities";

export interface TaskProgressBreakdown {
  total: number;
  notStarted: number;
  inProgress: number;
  blocked: number;
  completed: number;
  skipped: number;
  cancelled: number;
  overdue: number;
}

export interface GoalProgressResult {
  completedWeight: number;
  activeWeight: number;
  remainingWeight: number;

  progress: number;
  progressPercent: number;

  taskCount: number;
  completedTaskCount: number;
  remainingTaskCount: number;

  overdueTaskCount: number;
  blockedTaskCount: number;

  breakdown: TaskProgressBreakdown;

  isEmpty: boolean;
  isComplete: boolean;
}

export interface MiniGoalProgressResult
  extends GoalProgressResult {
  miniGoalId: string;
}

export interface GoalProgressSummary {
  goal: GoalProgressResult;
  miniGoals: MiniGoalProgressResult[];
}

function safeWeight(weight: number): number {
  if (!Number.isFinite(weight)) {
    return 1;
  }

  return weight > 0 ? weight : 1;
}

function isRemovedFromRequiredWork(
  status: TaskStatus
): boolean {
  return (
    status === "cancelled" ||
    status === "skipped"
  );
}

function isCompleted(
  status: TaskStatus
): boolean {
  return status === "completed";
}

function isBlocked(
  status: TaskStatus
): boolean {
  return status === "blocked";
}

function isOverdue(
  task: Task,
  now: number
): boolean {
  if (!task.deadline) {
    return false;
  }

  if (
    task.status === "completed" ||
    task.status === "cancelled" ||
    task.status === "skipped"
  ) {
    return false;
  }

  const deadline =
    new Date(task.deadline).getTime();

  if (!Number.isFinite(deadline)) {
    return false;
  }

  return deadline < now;
}

function createBreakdown(
  tasks: Task[],
  now: number
): TaskProgressBreakdown {
  const breakdown: TaskProgressBreakdown = {
    total: tasks.length,
    notStarted: 0,
    inProgress: 0,
    blocked: 0,
    completed: 0,
    skipped: 0,
    cancelled: 0,
    overdue: 0,
  };

  for (const task of tasks) {
    switch (task.status) {
      case "not_started":
        breakdown.notStarted += 1;
        break;

      case "in_progress":
        breakdown.inProgress += 1;
        break;

      case "blocked":
        breakdown.blocked += 1;
        break;

      case "completed":
        breakdown.completed += 1;
        break;

      case "skipped":
        breakdown.skipped += 1;
        break;

      case "cancelled":
        breakdown.cancelled += 1;
        break;
    }

    if (isOverdue(task, now)) {
      breakdown.overdue += 1;
    }
  }

  return breakdown;
}

export function computeGoalProgress(
  tasks: Task[],
  now: Date = new Date()
): GoalProgressResult {
  const nowMs = now.getTime();

  const requiredTasks = tasks.filter(
    (task) =>
      !isRemovedFromRequiredWork(task.status)
  );

  const activeWeight =
    requiredTasks.reduce(
      (sum, task) =>
        sum + safeWeight(task.weight),
      0
    );

  const completedWeight =
    requiredTasks
      .filter((task) =>
        isCompleted(task.status)
      )
      .reduce(
        (sum, task) =>
          sum + safeWeight(task.weight),
        0
      );

  const remainingWeight = Math.max(
    0,
    activeWeight - completedWeight
  );

  const rawProgress =
    activeWeight === 0
      ? 0
      : completedWeight / activeWeight;

  const progress = Math.min(
    1,
    Math.max(0, rawProgress)
  );

  const breakdown = createBreakdown(
    tasks,
    nowMs
  );

  const completedTaskCount =
    requiredTasks.filter((task) =>
      isCompleted(task.status)
    ).length;

  const remainingTaskCount =
    requiredTasks.length -
    completedTaskCount;

  const blockedTaskCount =
    requiredTasks.filter((task) =>
      isBlocked(task.status)
    ).length;

  const overdueTaskCount =
    requiredTasks.filter((task) =>
      isOverdue(task, nowMs)
    ).length;

  return {
    completedWeight,
    activeWeight,
    remainingWeight,

    progress,
    progressPercent:
      Math.round(progress * 10000) / 100,

    taskCount: requiredTasks.length,
    completedTaskCount,
    remainingTaskCount,

    overdueTaskCount,
    blockedTaskCount,

    breakdown,

    isEmpty: requiredTasks.length === 0,

    isComplete:
      requiredTasks.length > 0 &&
      remainingTaskCount === 0,
  };
}

export function computeMiniGoalProgress(
  miniGoalId: string,
  tasks: Task[],
  now: Date = new Date()
): MiniGoalProgressResult {
  const miniGoalTasks = tasks.filter(
    (task) =>
      task.miniGoalId === miniGoalId
  );

  return {
    miniGoalId,
    ...computeGoalProgress(
      miniGoalTasks,
      now
    ),
  };
}

export function computeGoalProgressSummary(
  miniGoals: MiniGoal[],
  tasks: Task[],
  now: Date = new Date()
): GoalProgressSummary {
  return {
    goal: computeGoalProgress(
      tasks,
      now
    ),

    miniGoals: miniGoals.map(
      (miniGoal) =>
        computeMiniGoalProgress(
          miniGoal.id,
          tasks,
          now
        )
    ),
  };
}
