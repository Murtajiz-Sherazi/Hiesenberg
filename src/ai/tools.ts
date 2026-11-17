import { ACTION_FIELDS } from "@/ai/contracts";
import {
  evaluateAIActionPermission,
  type AIActionPermission,
} from "@/ai/permissions";

export interface HeisenbergToolDefinition {
  name: string;
  description: string;
  category:
    | "read"
    | "goal"
    | "task"
    | "evidence"
    | "activity"
    | "commitment"
    | "capture"
    | "research"
    | "decision"
    | "memory"
    | "pattern"
    | "accountability"
    | "notification"
    | "control"
    | "security";
  parameters: Record<
    string,
    string
  >;
}

export interface HeisenbergTool
  extends HeisenbergToolDefinition {
  permission: AIActionPermission;
}

const TOOL_DEFINITIONS: HeisenbergToolDefinition[] =
  [
    { name: "update_mini_goal", description: "Propose changes to a mini-goal's name, description, target date or expected duration. The owner must approve the exact change.", category: "goal", parameters: { miniGoalId: "exact saved mini-goal ID", changes: "object: name?, description?, targetDate?, expectedDurationDays?" } },
    {
      name: "delete_data",
      description: "Request permanent deletion of a content record and linked descendants. Owner must review the scope and enter their Golden Key. Settings, credentials, approvals and security logs cannot be deleted.",
      category: "control",
      parameters: {
        objectType: "goal | mini_goal | task | proof | activity | commitment | idea | inbox | research | research_finding | research_source | decision | memory | pattern | experiment | notification | intervention | recovery | goal_snapshot",
        objectId: "exact existing record ID",
      },
    },
    {
      name: "list_goals",
      description:
        "Read the user's goals.",
      category: "read",
      parameters: {},
    },

    {
      name: "get_goal",
      description:
        "Read one goal and its basic state.",
      category: "read",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "get_goal_progress",
      description:
        "Read objective progress for a goal.",
      category: "accountability",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "get_goal_accountability",
      description:
        "Read objective accountability pressure and health for a goal.",
      category: "accountability",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "list_mini_goals",
      description:
        "Read mini-goals belonging to a goal.",
      category: "read",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "list_tasks",
      description:
        "Read tasks belonging to a goal.",
      category: "read",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "create_goal",
      description:
        "Create a new goal directly when it advances the user's objective.",
      category: "goal",
      parameters: {
        name: "string",
        description: "string?",
        why: "string?",
        category: "string?",
        priority:
          "low | medium | high | critical",
        targetDate: "ISO datetime?",
        expectedPace: "string?",
        successCriteria: "string?",
        notes: "string?",
      },
    },

    {
      name: "update_goal",
      description:
        "Propose changing an existing goal.",
      category: "goal",
      parameters: {
        goalId: "string",
        changes: "object",
      },
    },

    {
      name: "complete_goal",
      description:
        "Propose formally completing a goal.",
      category: "goal",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "reopen_goal",
      description:
        "Propose reopening a completed goal.",
      category: "goal",
      parameters: {
        goalId: "string",
        reason: "string",
      },
    },

    {
      name: "put_goal_on_hold",
      description:
        "Propose placing a goal on hold.",
      category: "goal",
      parameters: {
        goalId: "string",
        reason: "string?",
      },
    },

    {
      name: "resume_goal",
      description:
        "Propose resuming a goal that is on hold.",
      category: "goal",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "mark_goal_dying",
      description:
        "Propose moving a goal into the dying state.",
      category: "goal",
      parameters: {
        goalId: "string",
      },
    },

    {
      name: "kill_goal",
      description:
        "Propose permanently marking a goal dead according to Heisenberg lifecycle rules.",
      category: "goal",
      parameters: {
        goalId: "string",
        reason: "string?",
      },
    },

    {
      name: "create_mini_goal",
      description:
        "Create a mini-goal directly when useful.",
      category: "goal",
      parameters: {
        goalId: "string",
        name: "string",
        description: "string?",
        targetDate: "ISO datetime?",
        expectedDurationDays:
          "number?",
      },
    },

    {
      name: "create_task",
      description:
        "Create a task directly and classify whether the user or Heisenberg owns the work.",
      category: "task",
      parameters: {
        miniGoalId: "string",
        name: "string",
        description: "string?",
        weight: "number",
        difficulty: "number?",
        estimatedMinutes:
          "number?",
        deadline: "ISO datetime?",
        owner: "user | heisenberg",
      },
    },

    {
      name: "start_task",
      description:
        "Propose starting a task.",
      category: "task",
      parameters: {
        taskId: "string",
      },
    },

    {
      name: "complete_task",
      description:
        "Propose completing a task.",
      category: "task",
      parameters: {
        taskId: "string",
      },
    },

    {
      name: "block_task",
      description:
        "Propose marking a task blocked and recording why.",
      category: "task",
      parameters: {
        taskId: "string",
        reason: "string",
      },
    },

    {
      name: "skip_task",
      description:
        "Propose skipping a task.",
      category: "task",
      parameters: {
        taskId: "string",
        reason: "string?",
      },
    },

    {
      name: "cancel_task",
      description:
        "Propose cancelling a task.",
      category: "task",
      parameters: {
        taskId: "string",
        reason: "string?",
      },
    },

    {
      name: "add_proof",
      description:
        "Propose attaching evidence to a task.",
      category: "evidence",
      parameters: {
        taskId: "string",
        type: "proof type",
        name: "string?",
        location: "string?",
        content: "string?",
        description: "string?",
      },
    },

    {
      name: "record_activity",
      description:
        "Record actual work or activity performed by the user.",
      category: "activity",
      parameters: {
        goalId: "string?",
        taskId: "string?",
        type: "activity type",
        description: "string",
        startedAt: "ISO datetime",
        completedAt: "ISO datetime?",
        actualMinutes: "number?",
      },
    },

    {
      name: "create_commitment",
      description:
        "Propose recording a commitment.",
      category: "commitment",
      parameters: {
        goalId: "string?",
        taskId: "string?",
        type:
          "self | other_person | organization",
        description: "string",
        dueAt: "ISO datetime?",
      },
    },

    {
      name: "capture_inbox_item",
      description:
        "Capture a thought, task, idea, note, reminder, or activity into the Inbox.",
      category: "capture",
      parameters: {
        type:
          "idea | task | activity | note | reminder | thought",
        title: "string",
        content: "string?",
        source: "string?",
      },
    },

    {
      name: "create_research_project",
      description:
        "Propose creating a structured R&D project.",
      category: "research",
      parameters: {
        title: "string",
        description: "string?",
        goalId: "string?",
        taskId: "string?",
        ideaId: "string?",
        problemId: "string?",
        decisionId: "string?",
      },
    },

    {
      name: "add_research_finding",
      description:
        "Propose recording a research finding.",
      category: "research",
      parameters: {
        researchId: "string",
        title: "string",
        content: "string",
        evidenceType:
          "fact | assumption | estimate | interpretation | uncertain | conflicting_evidence",
        confidence: "number?",
        sourceIds: "string[]?",
      },
    },

    {
      name: "add_research_source",
      description:
        "Propose recording a research source.",
      category: "research",
      parameters: {
        researchId: "string",
        title: "string",
        url: "string?",
        publisher: "string?",
        reliability: "number?",
        relevance: "number?",
        independence: "number?",
        potentialBias: "string?",
        notes: "string?",
      },
    },

    {
      name: "create_decision",
      description:
        "Propose recording a structured decision.",
      category: "decision",
      parameters: {
        title: "string",
        description: "string",
        goalId: "string?",
        taskId: "string?",
        researchId: "string?",
        options: "string[]?",
        selectedOption: "string?",
        reasoning: "string?",
        expectedOutcome: "string?",
        uncertainty: "string?",
      },
    },

    {
      name: "record_decision_outcome",
      description:
        "Propose recording the actual outcome of an earlier decision.",
      category: "decision",
      parameters: {
        decisionId: "string",
        actualOutcome: "string",
      },
    },

    {
      name: "create_memory",
      description:
        "Propose storing a learned Heisenberg memory.",
      category: "memory",
      parameters: {
        scope:
          "global | goal | cross_goal",
        goalId: "string?",
        title: "string",
        content: "string",
        strength:
          "weak | moderate | strong | core",
        confidence: "number?",
        evidenceCount: "number?",
        sourcePatternIds:
          "string[]?",
      },
    },

    {
      name: "create_pattern",
      description:
        "Propose recording an evidence-backed behavioral or execution pattern.",
      category: "pattern",
      parameters: {
        title: "string",
        description: "string",
        polarity:
          "positive | negative | neutral",
        evidenceLevel:
          "fact | hypothesis | unknown",
        confidence: "number?",
        evidenceCount: "number?",
        domains: "string[]?",
        relatedGoalIds:
          "string[]?",
        relatedTaskIds:
          "string[]?",
        countermeasures:
          "string[]?",
        earlyWarningSignals:
          "string[]?",
      },
    },

    {
      name: "create_experiment",
      description:
        "Propose a controlled personal experiment to test a pattern or hypothesis.",
      category: "pattern",
      parameters: {
        title: "string",
        hypothesis: "string",
        conditions: "string?",
        expectedOutcome: "string?",
        relatedPatternId:
          "string?",
        goalId: "string?",
      },
    },

    {
      name: "create_notification",
      description:
        "Propose creating a Heisenberg notification.",
      category: "notification",
      parameters: {
        title: "string",
        message: "string",
        channel:
          "in_app | push | email",
        priority:
          "low | normal | high | critical",
        scheduledAt:
          "ISO datetime?",
        goalId: "string?",
        taskId: "string?",
      },
    },

    {
      name: "create_intervention",
      description:
        "Propose an accountability intervention.",
      category: "accountability",
      parameters: {
        type:
          "reminder | reality_check | challenge | warning | recovery | escalation | positive_feedback",
        title: "string",
        message: "string",
        reason: "string?",
        goalId: "string?",
        taskId: "string?",
        pressure: "number?",
      },
    },

    {
      name: "set_ui_preference",
      description:
        "Change a reversible Heisenberg interface preference such as tone, density, emphasis, or layout configuration.",
      category: "control",
      parameters: {
        key: "string",
        value: "any",
      },
    },

    {
      name: "use_override",
      description:
        "Request use of an available override.",
      category: "control",
      parameters: {
        overrideId: "string",
        reason: "string",
      },
    },
  ];

export const HEISENBERG_TOOLS: HeisenbergTool[] =
  [...TOOL_DEFINITIONS.filter(tool => Object.hasOwn(ACTION_FIELDS, tool.name)),
    ...Object.entries(ACTION_FIELDS).filter(([name]) => !TOOL_DEFINITIONS.some(tool => tool.name === name)).map(([name, fields]) => ({
      name, description: name.replaceAll("_", " "), category: "control" as const,
      parameters: { ...Object.fromEntries(fields.map(field => [field, "string (required)"])),
        ...(name.startsWith("update_") ? {changes:"object (required): name?, description?, deadline? (tasks), targetDate? (goals), weight? (tasks); never status or security fields"} : {}),
      },
    })),
  ].map(
    (tool) => ({
      ...tool,
      permission:
        evaluateAIActionPermission(
          tool.name
        ),
    })
  );

export function getHeisenbergTool(
  name: string
): HeisenbergTool | undefined {
  return HEISENBERG_TOOLS.find(
    (tool) => tool.name === name
  );
}

export function serializeHeisenbergTools(allowedMutations?: ReadonlySet<string>, compact=false): string {
  return [
    "====================",
    "HEISENBERG CAPABILITIES",
    "====================",
    "",
    "These are capabilities known to the Heisenberg system.",
    "",
    "Knowing a capability exists does NOT automatically authorize execution.",
    "",
    "Permission decisions are authoritative and must be respected.",
    "",
    JSON.stringify(HEISENBERG_TOOLS.filter(tool => Object.hasOwn(ACTION_FIELDS, tool.name) && (allowedMutations === undefined || /^(get_|list_)/.test(tool.name) || allowedMutations.has(tool.name))).map(tool=>compact?{name:tool.name,description:tool.description.slice(0,100),parameters:tool.parameters,permission:tool.permission.decision}:tool)),
  ].join("\n");
}
