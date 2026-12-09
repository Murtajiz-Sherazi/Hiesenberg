import type { Goal, MiniGoal, Task, ResearchProject, Decision } from "@/domain/entities";
// Canonical, authored fiction. Never reads a repository, prompt or production record.
export function demoState(now = new Date()) {
  const date = (offset: number) =>
    new Date(now.getTime() + offset * 86400000).toISOString();
  const id = (n: number) =>
    `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const goals = [
    "Launch a neighborhood observatory",
    "Build a solar-powered reading room",
    "Run the fictional Meridian half marathon",
  ].map<Goal>((name, index) => ({
    id: id(index + 1),
    name,
    description: "Fictional showcase project — not a real person's plan.",
    priority: index === 0 ? "high" : "medium",
    status: "active",
    targetDate: date(20 + index * 12),
    createdAt: date(-24),
  }));
  const miniGoals = goals.flatMap((goal, index) =>
    ["Lay the foundations", "Bring the idea to life"].map<MiniGoal>((name, j) => ({
      id: id(10 + index * 2 + j),
      goalId: goal.id,
      name,
      status: j === 0 ? "completed" : "active",
      createdAt: date(-20),
      ...(j === 0 ? { completedAt: date(-5) } : { targetDate: date(12) }),
    })),
  );
  const tasks = miniGoals.flatMap((mini, index) =>
    [
      "Collect evidence and compare options",
      "Put the next practical step into motion",
    ].map<Task>((name, j) => ({
      id: id(30 + index * 2 + j),
      miniGoalId: mini.id,
      name,
      status:
        index % 2 === 0 ? "completed" : j === 0 ? "in_progress" : "not_started",
      weight: j + 1,
      owner: "user",
      createdAt: date(-15),
      deadline: date(index % 2 === 0 ? -4 : index === 1 ? -1 : 8),
      ...(index % 2 === 0
        ? { startedAt: date(-9), completedAt: date(-6) }
        : j === 0
          ? { startedAt: date(-2) }
          : {}),
    })),
  );
  const research: ResearchProject = {
    id: id(60),
    title: "Fictional observatory location study",
    description:
      "A curated example comparing imagined locations, not live external research.",
    goalId: goals[0].id,
    status: "completed",
    conclusion:
      "In this fictional scenario, the library roof offers the clearest accessible view.",
    uncertainty:
      "Weather and permit assumptions are invented for this demonstration.",
    createdAt: date(-18),
    completedAt: date(-5),
  };
  const finding = {
    id: id(61),
    researchId: research.id,
    title: "An accessible rooftop",
    content:
      "Fictional evidence: the invented library site has level access and low simulated light pollution.",
    evidenceType: "assumption",
    confidence: 0.65,
    createdAt: date(-10),
  };
  const decision: Decision = {
    id: id(62),
    goalId: goals[0].id,
    researchId: research.id,
    title: "Choose the first observing site",
    description: "Fictional comparison for the showcase.",
    options: ["Library roof", "Community garden", "School courtyard"],
    selectedOption: "Library roof",
    reasoning:
      "The fictional accessibility and visibility assumptions favor this option.",
    status: "completed",
    createdAt: date(-12),
    decidedAt: date(-4),
  };
  const threadId = id(80);
  const conversation = {
    id: threadId,
    title: "Fictional Professor introduction",
    createdAt: date(-3),
    updatedAt: date(-3),
    messages: [
      {
        id: id(81),
        role: "user",
        content: "Show me how you turn an ambition into a practical plan.",
        createdAt: date(-3),
        status: "sent",
      },
      {
        id: id(82),
        role: "assistant",
        content:
          "SCRIPTED DEMO — FICTIONAL DATA. The observatory example moves from a goal to two milestones and four practical tasks. Explore the calendar to inspect the invented history. No AI call or real action occurred.",
        createdAt: date(-3),
        status: "sent",
        actions: [
          {
            action: "create_goal",
            status: "denied",
            message:
              "Illustrative receipt only — no application action executed.",
          },
        ],
      },
    ],
  };
  const period = now.toISOString().slice(0, 7);
  const report = {
    period,
    savedAt: date(-1),
    completedTasks: tasks.filter(
      (t) => t.status === "completed" && t.completedAt?.startsWith(period),
    ),
    commitments: [],
    decisions: decision.decidedAt?.startsWith(period) ? [decision] : [],
    research: research.completedAt?.startsWith(period) ? [research] : [],
    progressSnapshot: goals.map((goal) => ({ name: goal.name, progress: 50 })),
    nextPriorities: [
      {
        name: goals[0].name,
        reasons: ["Finish the fictional first observing session."],
      },
    ],
    limitations: "Fictional showcase snapshot, not a live account report.",
  };
  const setting = (key: string, value: unknown, n: number) => ({
    id: id(n),
    key,
    value: typeof value === "string" ? value : JSON.stringify(value),
    updatedAt: date(-1),
  });
  return {
    goals,
    miniGoals,
    tasks,
    researchProjects: [research],
    researchFindings: [finding],
    researchSources: [],
    decisions: [decision],
    ideas: [
      {
        id: id(63),
        name: "An illustrated night-sky journal",
        description: "Fictional concept ready for small-scale exploration.",
        status: "ready_for_goal",
        createdAt: date(-10),
      },
      {
        id: id(64),
        name: "A traveling book bicycle",
        description: "Fictional idea awaiting evidence.",
        status: "new",
        createdAt: date(-2),
      },
    ],
    memories: [
      {
        id: id(65),
        scope: "global",
        title: "Fictional planning preference",
        content:
          "The fictional showcase persona prefers small, evidence-based experiments.",
        strength: "moderate",
        createdAt: date(-10),
      },
    ],
    patterns: [
      {
        id: id(66),
        title: "Small sessions build momentum",
        description:
          "Illustrative pattern based only on the fictional sample records.",
        status: "hypothesis",
        polarity: "positive",
        evidenceLevel: "hypothesis",
        confidence: 0.6,
        relatedGoalIds: [goals[0].id],
        createdAt: date(-3),
      },
    ],
    proofs: [
      {
        id: id(67),
        taskId: tasks[0].id,
        type: "text",
        content: "Fictional completion evidence for the demonstration.",
        verificationStatus: "pending",
        createdAt: date(-6),
      },
    ],
    inboxItems: [
      {
        id: id(68),
        type: "thought",
        title: "Invite a fictional local science club",
        status: "unprocessed",
        createdAt: date(-1),
      },
    ],
    notifications: [
      {
        id: id(69),
        title: "Fictional showcase",
        message:
          "Everything in this workspace is invented. Editing and billable AI are disabled.",
        channel: "in_app",
        priority: "normal",
        status: "sent",
        createdAt: date(-1),
      },
    ],
    settings: [
      setting("ui.timezone", "Asia/Dubai", 90),
      setting(`private.chat.${threadId}`, conversation, 91),
      setting(`private.report.${period}`, report, 92),
    ],
    activities: [],
    commitments: [],
    experiments: [],
    approvals: [],
    overrides: [],
    interventions: [],
    goalHealthSnapshots: [],
    securityEvents: [],
    auditEvents: [],
    recoveryRecords: [],
  };
}
export const DEMO_QUESTIONS = [
  {
    question: "Who are you, Professor Heisenberg?",
    answer:
      "I am Professor Heisenberg, your thinking partner, planner and accountability companion. My job is to help you turn what you want into work you can actually finish.\n\nTell me a goal—for example, building a portfolio. We discuss what it should achieve, whether it should be a website, a video or a social profile, and what is realistic for your time and resources. I suggest mini-goals, tasks, priorities and deadlines for you to review.\n\nI am designed to carry the conversation forward: remember commitments, ask what happened, check progress and bring unfinished work back into focus. Accountability means asking for evidence, understanding genuine obstacles, challenging excuses constructively and suggesting a better strategy when the current one fails. Progress deserves recognition too.\n\nI can think, ask questions, challenge and suggest without permission. Adding, changing or deleting your goals, mini-goals, tasks, inbox items or deadlines requires your explicit approval. We can disagree and discuss the trade-offs; your yes or no is the final decision.\n\nThis demo is a scripted introduction with fictional records. It lets you explore the idea without live AI, real changes or background follow-up messages.",
  },
  {
    question: "How would you help me build a portfolio?",
    answer:
      "First, I would ask what your portfolio needs to prove, who will see it and what work you already have. We would compare a website, a video or a social profile against your time and resources.\n\nThen I would propose a small plan: choose your strongest work, write clear case studies, build the presentation, test it and publish it. I would suggest mini-goals, practical tasks and realistic deadlines. You review and approve the exact changes before they become records.\n\nFor accountability, the intended conversation is specific: ‘You planned to finish your first case study. What did you complete, and can you show me?’ If you are blocked, we examine the reason and discuss a better approach. I can challenge your assumptions, but you make the final decision.\n\nThis is a scripted walkthrough. No portfolio records were created, no live AI was called and no follow-up has been scheduled in this demo.",
  },
  {
    question: "How do goals become action?",
    answer:
      "SCRIPTED DEMO: Open the fictional observatory goal to see milestones, weighted tasks and saved evidence. Progress comes from the sample task states; no action was executed.",
  },
  {
    question: "What happens when I request deletion?",
    answer:
      "SIMULATED APPROVAL: A real account receives an exact deletion scope, an expiry and a Golden Key verification step. In this demo nothing is submitted, approved or deleted.",
  },
  {
    question: "Can you research for me?",
    answer:
      "SCRIPTED DEMO: Browse the fictional location study under R&D. Real accounts can run quota-limited research; this demonstration makes no Gemini or web requests.",
  },
];
