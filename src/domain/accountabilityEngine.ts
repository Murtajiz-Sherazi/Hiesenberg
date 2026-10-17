import type {

  Goal,

  GoalPriority,

  RecoveryMode,

  Task,

} from "./entities";



import {

  computeGoalProgress,

  type GoalProgressResult,

} from "./progressEngine";



export type GoalHealth =

  | "healthy"

  | "at_risk"

  | "critical"

  | "dying"

  | "on_hold";



export interface AccountabilityPressureBreakdown {

  priority: number;

  goalDeadline: number;

  taskDeadlines: number;

  inactivity: number;

  progress: number;

  blockedWork: number;

  structure: number;

  recoveryAdjustment: number;

}



export interface OverdueTaskAssessment {

  taskId: string;

  name: string;

  weight: number;

  deadline: string;

  overdueHours: number;

  overdueDays: number;

  pressure: number;

}



export interface GoalAccountabilityResult {

  health: GoalHealth;

  pressure: number;

  reasons: string[];



  breakdown: AccountabilityPressureBreakdown;



  progress: GoalProgressResult;



  overdueTasks: OverdueTaskAssessment[];



  latestActivityAt: string | null;

  inactiveHours: number | null;

  inactiveDays: number | null;



  evaluatedAt: string;

}



const HOUR_MS = 60 * 60 * 1000;

const DAY_MS = 24 * HOUR_MS;



function clamp(

  value: number,

  minimum: number,

  maximum: number

): number {

  return Math.min(

    maximum,

    Math.max(minimum, value)

  );

}



function safeWeight(weight: number): number {

  if (!Number.isFinite(weight)) {

    return 0;

  }



  return Math.max(0, weight);

}



function priorityMultiplier(
  priority: GoalPriority
): number {
  switch (priority) {
    case "low":
      return 0.9;
    case "medium":
      return 1;
    case "high":
      return 1.1;
    case "critical":
      return 1.2;
  }
}

function parseTimestamp(

  value?: string

): number | null {

  if (!value) {

    return null;

  }



  const timestamp = new Date(value).getTime();



  return Number.isFinite(timestamp)

    ? timestamp

    : null;

}



function daysUntil(

  date: string | undefined,

  nowMs: number

): number | null {

  const timestamp = parseTimestamp(date);



  if (timestamp === null) {

    return null;

  }



  return (

    (timestamp - nowMs) /

    DAY_MS

  );

}



function goalDeadlinePressure(

  goal: Goal,

  nowMs: number

): number {

  const days = daysUntil(

    goal.targetDate,

    nowMs

  );



  if (days === null) {

    return 0;

  }



  if (days < -14) return 25;

  if (days < -7) return 23;

  if (days < -3) return 20;

  if (days < 0) return 17;



  if (days <= 1) return 15;

  if (days <= 3) return 12;

  if (days <= 7) return 8;

  if (days <= 14) return 4;



  return 0;

}



function latestActivityTimestamp(

  tasks: Task[]

): number | null {

  const timestamps: number[] = [];



  for (const task of tasks) {

    const values = [

      task.createdAt,

      task.startedAt,

      task.completedAt,

      task.skippedAt,

      task.cancelledAt,

      task.blockedAt,

    ];



    for (const value of values) {

      const timestamp =

        parseTimestamp(value);



      if (timestamp !== null) {

        timestamps.push(timestamp);

      }

    }

  }



  if (timestamps.length === 0) {

    return null;

  }



  return Math.max(...timestamps);

}



function inactivityPressure(

  tasks: Task[],

  nowMs: number

): {

  pressure: number;

  latestActivityAt: string | null;

  inactiveHours: number | null;

  inactiveDays: number | null;

} {

  const latest =

    latestActivityTimestamp(tasks);



  if (latest === null) {

    return {

      pressure: tasks.length === 0 ? 0 : 8,

      latestActivityAt: null,

      inactiveHours: null,

      inactiveDays: null,

    };

  }



  const elapsedMs = Math.max(

    0,

    nowMs - latest

  );



  const inactiveHours =

    elapsedMs / HOUR_MS;



  const inactiveDays =

    elapsedMs / DAY_MS;



  let pressure = 0;



  if (inactiveHours < 24) {

    pressure = 0;

  } else if (inactiveHours < 48) {

    pressure = 3;

  } else if (inactiveDays < 4) {

    pressure = 7;

  } else if (inactiveDays < 7) {

    pressure = 12;

  } else if (inactiveDays < 14) {

    pressure = 18;

  } else if (inactiveDays < 30) {

    pressure = 24;

  } else {

    pressure = 30;

  }



  return {

    pressure,

    latestActivityAt:

      new Date(latest).toISOString(),

    inactiveHours,

    inactiveDays,

  };

}



function progressPressure(

  progress: GoalProgressResult

): number {

  if (progress.isEmpty) {

    return 8;

  }



  if (progress.isComplete) {

    return 0;

  }



  if (progress.progress >= 0.75) {

    return 2;

  }



  if (progress.progress >= 0.5) {

    return 5;

  }



  if (progress.progress >= 0.25) {

    return 9;

  }



  if (progress.progress > 0) {

    return 13;

  }



  return 17;

}



function blockedWorkPressure(

  tasks: Task[]

): number {

  const activeTasks = tasks.filter(

    (task) =>

      task.status !== "completed" &&

      task.status !== "cancelled" &&

      task.status !== "skipped"

  );



  if (activeTasks.length === 0) {

    return 0;

  }



  const blockedTasks =

    activeTasks.filter(

      (task) => task.status === "blocked"

    );



  if (blockedTasks.length === 0) {

    return 0;

  }



  const activeWeight =

    activeTasks.reduce(

      (sum, task) =>

        sum + safeWeight(task.weight),

      0

    );



  const blockedWeight =

    blockedTasks.reduce(

      (sum, task) =>

        sum + safeWeight(task.weight),

      0

    );



  if (activeWeight <= 0) {

    return Math.min(

      10,

      blockedTasks.length * 3

    );

  }



  const ratio =

    blockedWeight / activeWeight;



  return clamp(

    Math.round(ratio * 15),

    2,

    15

  );

}



function structurePressure(

  tasks: Task[]

): number {

  if (tasks.length === 0) {

    return 10;

  }



  const meaningfulTasks =

    tasks.filter(

      (task) =>

        task.status !== "cancelled" &&

        task.status !== "skipped"

    );



  if (meaningfulTasks.length === 0) {

    return 5;

  }



  return 0;

}



function overdueSeverityMultiplier(

  overdueHours: number

): number {

  if (overdueHours <= 1) {

    return 0.25;

  }



  if (overdueHours <= 6) {

    return 0.5;

  }



  if (overdueHours <= 24) {

    return 0.8;

  }



  if (overdueHours <= 48) {

    return 1;

  }



  if (overdueHours <= 72) {

    return 1.25;

  }



  if (overdueHours <= 168) {

    return 1.5;

  }



  if (overdueHours <= 336) {

    return 1.8;

  }



  return 2;

}



function assessOverdueTasks(

  tasks: Task[],

  nowMs: number

): OverdueTaskAssessment[] {

  const activeTasks =

    tasks.filter(

      (task) =>

        task.status !== "completed" &&

        task.status !== "cancelled" &&

        task.status !== "skipped"

    );



  const totalActiveWeight =

    activeTasks.reduce(

      (sum, task) =>

        sum + safeWeight(task.weight),

      0

    );



  const assessments:

    OverdueTaskAssessment[] = [];



  for (const task of activeTasks) {

    const deadline =

      parseTimestamp(task.deadline);



    if (

      deadline === null ||

      deadline >= nowMs

    ) {

      continue;

    }



    const overdueHours =

      (nowMs - deadline) / HOUR_MS;



    const overdueDays =

      overdueHours / 24;



    const weight =

      safeWeight(task.weight);



    const relativeWeight =

      totalActiveWeight > 0

        ? weight / totalActiveWeight

        : 0;



    const weightFactor =

      1 +

      Math.min(

        2,

        relativeWeight * 4

      );



    const severity =

      overdueSeverityMultiplier(

        overdueHours

      );



    const rawPressure =

      2.5 *

      severity *

      weightFactor;



    const pressure = clamp(

      Math.round(rawPressure),

      1,

      15

    );



    assessments.push({

      taskId: task.id,

      name: task.name,

      weight,

      deadline:

        new Date(deadline).toISOString(),

      overdueHours,

      overdueDays,

      pressure,

    });

  }



  return assessments.sort(

    (a, b) =>

      b.pressure - a.pressure

  );

}



function taskDeadlinePressure(

  overdueTasks: OverdueTaskAssessment[]

): number {

  const combined =

    overdueTasks.reduce(

      (sum, task) =>

        sum + task.pressure,

      0

    );



  return clamp(

    combined,

    0,

    25

  );

}



function recoveryAdjustment(

  recoveryMode: RecoveryMode | undefined

): number {

  if (recoveryMode === "recovery") {

    return -15;

  }



  return 0;

}



function determineHealth(

  pressure: number

): GoalHealth {

  if (pressure >= 80) {

    return "dying";

  }



  if (pressure >= 60) {

    return "critical";

  }



  if (pressure >= 35) {

    return "at_risk";

  }



  return "healthy";

}



function pluralize(

  count: number,

  singular: string,

  plural: string

): string {

  return count === 1

    ? singular

    : plural;

}



function formatDays(

  value: number

): string {

  if (value < 1) {

    const hours = Math.max(

      1,

      Math.round(value * 24)

    );



    return `${hours} ${pluralize(

      hours,

      "hour",

      "hours"

    )}`;

  }



  const rounded =

    Math.round(value * 10) / 10;



  return `${rounded} ${pluralize(

    rounded,

    "day",

    "days"

  )}`;

}



export function evaluateGoalAccountability(

  goal: Goal,

  tasks: Task[],

  now: Date = new Date()

): GoalAccountabilityResult {

  const nowMs = now.getTime();



  const progress =

    computeGoalProgress(

      tasks,

      now

    );



  const baseResult = {

    progress,

    overdueTasks:

      [] as OverdueTaskAssessment[],

    latestActivityAt:

      null as string | null,

    inactiveHours:

      null as number | null,

    inactiveDays:

      null as number | null,

    evaluatedAt: now.toISOString(),

  };



  if (goal.status === "on_hold") {

    return {

      health: "on_hold",

      pressure: 0,

      reasons: [

        "Goal is currently on hold.",

      ],



      breakdown: {

        priority: 0,

        goalDeadline: 0,

        taskDeadlines: 0,

        inactivity: 0,

        progress: 0,

        blockedWork: 0,

        structure: 0,

        recoveryAdjustment: 0,

      },



      ...baseResult,

    };

  }



  if (goal.status === "dead") {

    return {

      health: "dying",

      pressure: 100,

      reasons: [

        "Goal is dead and cannot continue.",

      ],



      breakdown: {

        priority: 0,

        goalDeadline: 0,

        taskDeadlines: 0,

        inactivity: 0,

        progress: 0,

        blockedWork: 0,

        structure: 0,

        recoveryAdjustment: 0,

      },



      ...baseResult,

    };

  }



  if (goal.status === "completed") {

    return {

      health: "healthy",

      pressure: 0,

      reasons: [

        "Goal is completed.",

      ],



      breakdown: {

        priority: 0,

        goalDeadline: 0,

        taskDeadlines: 0,

        inactivity: 0,

        progress: 0,

        blockedWork: 0,

        structure: 0,

        recoveryAdjustment: 0,

      },



      ...baseResult,

    };

  }



  const reasons: string[] = [];



  // Priority does not manufacture pressure.
  // It only amplifies pressure created by actual execution risk.
  const priority = 0;



  const goalDeadline =

    goalDeadlinePressure(

      goal,

      nowMs

    );



  const inactivity =

    inactivityPressure(

      tasks,

      nowMs

    );



  const progressComponent =

    progressPressure(progress);



  const blockedWork =

    blockedWorkPressure(tasks);



  const structure =

    structurePressure(tasks);



  const overdueTasks =

    assessOverdueTasks(

      tasks,

      nowMs

    );



  const taskDeadlines =

    taskDeadlinePressure(

      overdueTasks

    );



  const recovery =

    recoveryAdjustment(

      goal.recoveryMode

    );



  const breakdown:

    AccountabilityPressureBreakdown = {

      priority,

      goalDeadline,

      taskDeadlines,

      inactivity:

        inactivity.pressure,

      progress:

        progressComponent,

      blockedWork,

      structure,

      recoveryAdjustment:

        recovery,

    };



  const riskPressure =
    goalDeadline +
    taskDeadlines +
    inactivity.pressure +
    progressComponent +
    blockedWork +
    structure;

  const multiplier =
    priorityMultiplier(goal.priority);

  let pressure =
    riskPressure * multiplier +
    recovery;

  pressure = clamp(
    Math.round(pressure),
    0,
    100
  );



  const targetDays =

    daysUntil(

      goal.targetDate,

      nowMs

    );



  if (targetDays !== null) {

    if (targetDays < 0) {

      reasons.push(

        `Goal target date passed ${formatDays(

          Math.abs(targetDays)

        )} ago.`

      );

    } else if (targetDays <= 1) {

      reasons.push(

        "Goal target date is within 24 hours."

      );

    } else if (targetDays <= 3) {

      reasons.push(

        "Goal target date is approaching within 3 days."

      );

    } else if (targetDays <= 7) {

      reasons.push(

        "Goal target date is approaching within 7 days."

      );

    }

  }



  if (overdueTasks.length > 0) {

    const overdueWeight =

      overdueTasks.reduce(

        (sum, task) =>

          sum + task.weight,

        0

      );



    reasons.push(

      `${overdueTasks.length} active ${pluralize(

        overdueTasks.length,

        "task is",

        "tasks are"

      )} overdue with ${overdueWeight} total weight.`

    );



    const worst =

      overdueTasks[0];



    if (worst) {

      reasons.push(

        `"${worst.name}" is overdue by approximately ${formatDays(

          worst.overdueDays

        )}.`

      );

    }

  }



  if (

    inactivity.inactiveHours !== null &&

    inactivity.inactiveHours >= 48

  ) {

    reasons.push(

      `No recorded task activity for approximately ${formatDays(

        inactivity.inactiveDays ?? 0

      )}.`

    );

  }



  if (progress.isEmpty) {

    reasons.push(

      "Goal has no active required tasks."

    );

  } else {

    if (

      progress.progress === 0 &&

      progress.taskCount > 0

    ) {

      reasons.push(

        "No required task has been completed yet."

      );

    }



    if (

      progress.progress > 0 &&

      progress.progress < 0.25

    ) {

      reasons.push(

        `Verified completion remains low at ${progress.progressPercent}%.`

      );

    }

  }



  if (progress.blockedTaskCount > 0) {

    reasons.push(

      `${progress.blockedTaskCount} ${pluralize(

        progress.blockedTaskCount,

        "task is",

        "tasks are"

      )} currently blocked.`

    );

  }



  if (

    goal.recoveryMode === "recovery"

  ) {

    reasons.push(

      "Recovery Mode is reducing accountability pressure temporarily."

    );

  }



  if (

    reasons.length === 0 &&

    pressure < 35

  ) {

    reasons.push(

      "Goal is currently within normal accountability range."

    );

  }



  return {

    health:

      determineHealth(pressure),



    pressure,



    reasons,



    breakdown,



    progress,



    overdueTasks,



    latestActivityAt:

      inactivity.latestActivityAt,



    inactiveHours:

      inactivity.inactiveHours,



    inactiveDays:

      inactivity.inactiveDays,



    evaluatedAt:

      now.toISOString(),

  };

}