import {
  HeisenbergService,
} from "@/application/heisenbergService";

import {
  repository,
} from "@/infrastructure/jsonFileRepository";

import type {
  AIMemory,
  MemoryStrength,
} from "@/domain/entities";

const service =
  new HeisenbergService(repository);

export type MemoryLearningAction =
  | "ignore"
  | "create"
  | "reinforce"
  | "update";

export interface MemoryCandidate {
  title: string;
  content: string;

  strength?: MemoryStrength;

  confidence?: number;

  explicit?: boolean;

  goalId?: string;
}

export interface MemoryLearningResult {
  action: MemoryLearningAction;

  memory?: AIMemory;

  reason: string;
}

const STRENGTH_ORDER:
  MemoryStrength[] = [
    "weak",
    "moderate",
    "strong",
    "core",
  ];

function normalize(
  value: string
): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function clampConfidence(
  value: number
): number {
  return Math.max(
    0,
    Math.min(1, value)
  );
}

function nextStrength(
  current: MemoryStrength
): MemoryStrength {
  const index =
    STRENGTH_ORDER.indexOf(current);

  if (
    index < 0 ||
    index >=
      STRENGTH_ORDER.length - 1
  ) {
    return current;
  }

  return STRENGTH_ORDER[
    index + 1
  ];
}

function looksEquivalent(
  existing: AIMemory,
  candidate: MemoryCandidate
): boolean {
  const existingTitle =
    normalize(existing.title);

  const candidateTitle =
    normalize(candidate.title);

  if (
    existingTitle ===
    candidateTitle
  ) {
    return true;
  }

  const existingContent =
    normalize(existing.content);

  const candidateContent =
    normalize(candidate.content);

  return (
    existingContent ===
    candidateContent
  );
}

function looksLikeExplicitMemoryRequest(
  message: string
): boolean {
  const normalized =
    normalize(message);

  const phrases = [
    "remember that",
    "remember this",
    "remember my",
    "keep in mind that",
    "keep this in mind",
    "don't forget that",
    "do not forget that",
    "save this",
    "save that",
    "note that",
  ];

  return phrases.some(
    (phrase) =>
      normalized.includes(phrase)
  );
}

function shouldIgnoreCandidate(
  candidate: MemoryCandidate
): boolean {
  const title =
    candidate.title.trim();

  const content =
    candidate.content.trim();

  if (
    title.length < 2 ||
    content.length < 3
  ) {
    return true;
  }

  return false;
}

function getDefaultStrength(
  candidate: MemoryCandidate
): MemoryStrength {
  if (candidate.strength) {
    return candidate.strength;
  }

  if (candidate.explicit) {
    return "strong";
  }

  return "weak";
}

function getDefaultConfidence(
  candidate: MemoryCandidate
): number {
  if (
    candidate.confidence !==
    undefined
  ) {
    return clampConfidence(
      candidate.confidence
    );
  }

  return candidate.explicit
    ? 0.95
    : 0.65;
}

async function findMatchingMemory(
  candidate: MemoryCandidate
): Promise<AIMemory | undefined> {
  const memories =
    candidate.goalId
      ? await service.listGoalMemories(
          candidate.goalId
        )
      : await service.listMemories();

  return memories.find(
    (memory) =>
      !memory.neverLearn &&
      looksEquivalent(
        memory,
        candidate
      )
  );
}

async function reinforceMemory(
  memory: AIMemory,
  candidate: MemoryCandidate
): Promise<AIMemory> {
  const oldEvidence =
    memory.evidenceCount ?? 1;

  const newEvidence =
    oldEvidence + 1;

  const oldConfidence =
    memory.confidence ?? 0.6;

  const confidenceBoost =
    candidate.explicit
      ? 0.12
      : 0.05;

  const newConfidence =
    clampConfidence(
      oldConfidence +
        confidenceBoost
    );

  let strength =
    memory.strength;

  if (
    newEvidence >= 3 &&
    newConfidence >= 0.75
  ) {
    strength =
      nextStrength(strength);
  }

  return service.updateMemory(
    memory.id,
    {
      content:
        candidate.content.trim(),

      strength,

      confidence:
        newConfidence,

      evidenceCount:
        newEvidence,

      lastConfirmedAt:
        new Date().toISOString(),

      decayedAt: null,
    }
  );
}

export async function learnMemoryCandidate(
  candidate: MemoryCandidate
): Promise<MemoryLearningResult> {
  if (
    shouldIgnoreCandidate(
      candidate
    )
  ) {
    return {
      action: "ignore",
      reason:
        "Candidate did not contain enough meaningful information.",
    };
  }

  const existing =
    await findMatchingMemory(
      candidate
    );

  if (existing) {
    if (existing.neverLearn) {
      return {
        action: "ignore",
        memory: existing,
        reason:
          "Matching memory is marked Never Learn.",
      };
    }

    const reinforced =
      await reinforceMemory(
        existing,
        candidate
      );

    return {
      action: "reinforce",
      memory: reinforced,
      reason:
        "Existing memory was confirmed by new evidence.",
    };
  }

  const created =
    await service.createMemory({
      scope:
        candidate.goalId
          ? "goal"
          : "global",

      goalId:
        candidate.goalId,

      title:
        candidate.title.trim(),

      content:
        candidate.content.trim(),

      strength:
        getDefaultStrength(
          candidate
        ),

      confidence:
        getDefaultConfidence(
          candidate
        ),

      evidenceCount: 1,

      neverLearn: false,
    });

  return {
    action: "create",
    memory: created,
    reason:
      "New durable memory was created.",
  };
}

export function userExplicitlyRequestedMemory(
  message: string
): boolean {
  return looksLikeExplicitMemoryRequest(
    message
  );
}