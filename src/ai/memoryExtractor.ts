import type {
  AIMemory,
  MemoryStrength,
} from "@/domain/entities";
import { memoryForContext } from "@/domain/memoryKnowledge";

import type {
  HeisenbergChatMessage,
} from "@/ai/openaiClient";

export interface ExtractedMemoryCandidate {
  title: string;
  content: string;
  strength: MemoryStrength;
  confidence: number;
  explicit: boolean;
  goalId?: string;
}

export interface MemoryExtractionResult {
  shouldAnalyze: boolean;
  candidates: ExtractedMemoryCandidate[];
  reason: string;
}

interface GeminiMemoryResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;

  error?: {
    message?: string;
  };
}

interface ParsedMemoryExtraction {
  memories?: Array<{
    title?: unknown;
    content?: unknown;
    strength?: unknown;
    confidence?: unknown;
    explicit?: unknown;
  }>;
}

const MEMORY_TRIGGER_PHRASES = [
  "remember",
  "remember that",
  "remember this",
  "remember my",
  "keep in mind",
  "don't forget",
  "do not forget",
  "save this",
  "save that",
  "note that",
  "i prefer",
  "i like",
  "i love",
  "i hate",
  "i dislike",
  "i usually",
  "i always",
  "i never",
  "i tend to",
  "my favorite",
  "my favourite",
  "my goal",
  "my plan",
  "i want to",
  "i'm trying to",
  "i am trying to",
  "i work",
  "i study",
  "i live",
  "i speak",
  "i'm from",
  "i am from",
  "i changed",
  "i no longer",
  "not anymore",
];

const VALID_STRENGTHS:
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

function clamp(
  value: number
): number {
  return Math.max(
    0,
    Math.min(1, value)
  );
}

function isMemoryStrength(
  value: unknown
): value is MemoryStrength {
  return (
    typeof value === "string" &&
    VALID_STRENGTHS.includes(
      value as MemoryStrength
    )
  );
}

function containsMemoryTrigger(
  message: string
): boolean {
  const normalized =
    normalize(message);

  return MEMORY_TRIGGER_PHRASES.some(
    (trigger) =>
      normalized.includes(trigger)
  );
}

function containsPersonalStatement(
  message: string
): boolean {
  const normalized =
    normalize(message);

  const personalPatterns = [
    /\bi am\b/,
    /\bi'm\b/,
    /\bi have\b/,
    /\bi've\b/,
    /\bi want\b/,
    /\bi need\b/,
    /\bi prefer\b/,
    /\bi like\b/,
    /\bi love\b/,
    /\bi hate\b/,
    /\bi dislike\b/,
    /\bi usually\b/,
    /\bi always\b/,
    /\bi never\b/,
    /\bmy\b/,
    /\bfor me\b/,
  ];

  return personalPatterns.some(
    (pattern) =>
      pattern.test(normalized)
  );
}

export function shouldAnalyzeForMemory(
  message: string
): boolean {
  const cleaned =
    message.trim();

  if (!cleaned) {
    return false;
  }

  /*
   * Very short conversational messages are
   * normally useless as durable memory.
   */
  if (
    cleaned.length < 12 &&
    !containsMemoryTrigger(cleaned)
  ) {
    return false;
  }

  return (
    containsMemoryTrigger(cleaned) ||
    containsPersonalStatement(cleaned)
  );
}

function extractGeminiText(
  response: GeminiMemoryResponse
): string {
  const pieces: string[] = [];

  for (
    const candidate of
    response.candidates ?? []
  ) {
    for (
      const part of
      candidate.content?.parts ?? []
    ) {
      if (
        typeof part.text === "string" &&
        part.text.trim()
      ) {
        pieces.push(
          part.text.trim()
        );
      }
    }
  }

  return pieces.join("\n").trim();
}

function stripCodeFence(
  value: string
): string {
  const trimmed =
    value.trim();

  if (
    trimmed.startsWith("```") &&
    trimmed.endsWith("```")
  ) {
    return trimmed
      .replace(
        /^```(?:json)?\s*/i,
        ""
      )
      .replace(
        /\s*```$/,
        ""
      )
      .trim();
  }

  return trimmed;
}

function parseCandidates(
  raw: string,
  goalId?: string
): ExtractedMemoryCandidate[] {
  if (!raw) {
    return [];
  }

  let parsed:
    ParsedMemoryExtraction;

  try {
    parsed =
      JSON.parse(
        stripCodeFence(raw)
      ) as ParsedMemoryExtraction;
  } catch {
    console.warn(
      "Professor memory extraction returned invalid JSON."
    );

    return [];
  }

  if (
    !Array.isArray(
      parsed.memories
    )
  ) {
    return [];
  }

  const candidates:
    ExtractedMemoryCandidate[] = [];

  for (
    const item of parsed.memories
  ) {
    if (
      typeof item.title !==
        "string" ||
      typeof item.content !==
        "string"
    ) {
      continue;
    }

    const title =
      item.title.trim();

    const content =
      item.content.trim();

    if (
      title.length < 2 ||
      content.length < 3
    ) {
      continue;
    }

    const strength =
      isMemoryStrength(
        item.strength
      )
        ? item.strength
        : "weak";

    const confidence =
      typeof item.confidence ===
        "number" &&
      Number.isFinite(
        item.confidence
      )
        ? clamp(
            item.confidence
          )
        : 0.65;

    candidates.push({
      title,
      content,
      strength,
      confidence,

      explicit:
        item.explicit === true,

      goalId,
    });
  }

  return candidates;
}

function serializeExistingMemories(
  memories: AIMemory[]
): string {
  if (memories.length === 0) {
    return "No existing memories.";
  }

  return JSON.stringify(
    memories.filter(memory=>!memory.neverLearn).map(memoryForContext).map(
      (memory) => ({
        id: memory.id,
        scope: memory.scope,
        goalId:
          memory.goalId,
        title:
          memory.title,
        content:
          memory.content,
        strength:
          memory.strength,
        confidence:
          memory.confidence,
        evidenceCount:
          memory.evidenceCount,
        neverLearn:
          memory.neverLearn,
        lastConfirmedAt:
          memory.lastConfirmedAt,
      })
    ),
    null,
    2
  );
}

function serializeRecentHistory(
  history:
    HeisenbergChatMessage[]
): string {
  /*
   * Memory extraction does not need the
   * user's entire chat history.
   *
   * Keeping this small improves speed,
   * cost and privacy.
   */
  const recent =
    history.slice(-6);

  if (recent.length === 0) {
    return "No recent history.";
  }

  return recent
    .map((message) => {
      const speaker =
        message.role === "user"
          ? "USER"
          : "PROFESSOR";

      return `${speaker}: ${message.content}`;
    })
    .join("\n\n");
}

export async function extractMemoryCandidates(
  input: {
    message: string;
    history?: HeisenbergChatMessage[];
    existingMemories: AIMemory[];
    goalId?: string;
    apiKey: string;
    model: string;
    reviewApproved?: boolean;
  }
): Promise<MemoryExtractionResult> {
  if (input.reviewApproved !== true) return {shouldAnalyze:false,candidates:[],reason:"Automatic extraction is disabled; reviewed source text is required."};
  if (
    !shouldAnalyzeForMemory(
      input.message
    )
  ) {
    return {
      shouldAnalyze: false,
      candidates: [],
      reason:
        "Message did not contain a meaningful memory signal.",
    };
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      input.model
    )}:generateContent`;

  const instruction = `
You are the memory extraction component of Heisenberg.

Your ONLY job is to identify durable information about the user that may
be useful in future conversations.

Do not converse with the user.

Do not provide advice.

Do not summarize the conversation.

Return JSON only.

Durable memory may include:

- stable personal facts
- explicit preferences
- communication preferences
- long-term ambitions
- important ongoing plans
- durable constraints
- recurring routines
- meaningful working preferences
- explicitly stated values
- important user-defined rules
- corrections to previously known information

Do NOT create memory from:

- greetings
- jokes
- temporary moods
- one-time meals
- random temporary events
- rhetorical statements
- obvious test data
- Professor's own statements
- unsupported inference
- sensitive traits inferred rather than explicitly provided
- information already represented accurately by existing memory

One message may contain zero, one, or several useful memories.

Strength guidance:

weak:
Potentially useful but based on limited evidence.

moderate:
Clearly stated and likely useful later.

strong:
Explicitly important, repeatedly supported, or directly requested to remember.

core:
Fundamental durable information central to understanding the user.
Use core very rarely.

Confidence must be between 0 and 1.

"explicit" means the user explicitly requested that the information be
remembered or clearly framed it as information Heisenberg should retain.

If nothing deserves durable memory, return:

{"memories":[]}

Otherwise return exactly:

{
  "memories": [
    {
      "title": "Short stable title",
      "content": "Concise factual memory written in third person.",
      "strength": "weak | moderate | strong | core",
      "confidence": 0.0,
      "explicit": false
    }
  ]
}

Do not include Markdown.
Do not include code fences.
Do not include commentary.
`.trim();

  const prompt = [
    "====================",
    "EXISTING MEMORY",
    "====================",
    "",
    serializeExistingMemories(
      input.existingMemories
    ),

    "",
    "====================",
    "RECENT CONVERSATION",
    "====================",
    "",
    serializeRecentHistory(
      input.history ?? []
    ),

    "",
    "====================",
    "CURRENT USER MESSAGE",
    "====================",
    "",
    input.message.trim(),
  ].join("\n");

  try {
    const response =
      await fetch(
        endpoint,
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",

            "x-goog-api-key":
              input.apiKey,
          },

          body:
            JSON.stringify({
              system_instruction: {
                parts: [
                  {
                    text:
                      instruction,
                  },
                ],
              },

              contents: [
                {
                  role: "user",

                  parts: [
                    {
                      text:
                        prompt,
                    },
                  ],
                },
              ],

              generationConfig: {
                responseMimeType:
                  "application/json",
              },
            }),
        }
      );

    if (!response.ok) {
      let detail =
        `HTTP ${response.status}`;

      try {
        const errorData =
          (await response.json()) as
            GeminiMemoryResponse;

        detail =
          errorData.error
            ?.message ??
          detail;
      } catch {
        // Keep HTTP status.
      }

      console.warn(
        `Professor memory extraction skipped: ${detail}`
      );

      return {
        shouldAnalyze: true,
        candidates: [],
        reason:
          "Memory extraction provider request failed.",
      };
    }

    const data =
      (await response.json()) as
        GeminiMemoryResponse;

    const raw =
      extractGeminiText(data);

    const candidates =
      parseCandidates(
        raw,
        input.goalId
      );

    return {
      shouldAnalyze: true,
      candidates,

      reason:
        candidates.length > 0
          ? "Durable memory candidates were identified."
          : "No durable memory was identified.",
    };
  } catch (error) {
    console.warn(
      "Professor memory extraction failed:",
      error
    );

    /*
     * Memory failure must never break
     * Professor's main conversation.
     */
    return {
      shouldAnalyze: true,
      candidates: [],
      reason:
        "Memory extraction failed safely.",
    };
  }
}
