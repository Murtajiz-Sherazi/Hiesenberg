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
      looksEquivalent(
        memory,
        candidate
      )
  );
}

export async function learnMemoryCandidate(
  candidate: MemoryCandidate
): Promise<MemoryLearningResult> {
  if (!candidate.explicit) return {action:"ignore",reason:"Automatic memory learning is disabled. Explicit retention or review is required."};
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

    return {action:"ignore",memory:existing,reason:normalize(existing.content)===normalize(candidate.content)?"Already retained; repeated extraction does not increase confidence.":"Conflicting information requires an explicit memory correction; no value was overwritten."};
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
