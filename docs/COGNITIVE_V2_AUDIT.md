# Cognitive Engine V2: repository audit

Date: 2026-11-08, Asia/Dubai. Baseline: main `840ccbe4e5701bb48d9637ea78f52fdc92a03d86`.

This is the requested audit/design milestone, not an implemented cognitive upgrade. No production credentials are used for the synthetic baseline. No production data, application behavior, provider settings or infrastructure is changed by this milestone. Production merge/deployment requires explicit owner approval.

## Findings

| Area | Existing capability and source | Gap / implication |
|---|---|---|
| Personality | Full and compact identities in `src/ai/identity.ts`; evidence, independence, privacy and conversational tone already described | A large instruction set does not create durable understanding. Personality settings currently expose name/timezone, not challenge/detail/humor preferences |
| Shared conversation | `src/application/professorConversation.ts`, `conversations.ts`; saved account-scoped threads; source labels; retry/idempotency; same selected thread on web/Telegram | Only selected-thread recent history is assembled. No cross-thread retrieval or rolling summary. 100-thread and 300-message/thread limits preserve history but require starting another thread |
| Effective history | Service passes last 20 sent messages; `openaiClient.ts` serializes last 12, capped at 2,000 characters/message | Earlier corrections, decisions and referents fall out of context despite remaining stored. Truncation is not semantic summarization |
| Memory storage | `AIMemory` in `src/domain/entities.ts`; global/goal/cross-goal scope, strength, confidence, evidence count, dates, Never Learn; persistent account JSON in Supabase | No explicit episodic/semantic/project/commitment/preference/outcome classification, fact-vs-inference labels, conversation evidence IDs, validity intervals or supersession chain |
| Retrieval | `src/ai/contextBuilder.ts`: query substring overlap, up to 8 active/on-hold goals and 15 memories; bounded JSON serialization | No semantic index, entity resolution, recency/validity weighting, conflict exclusion or topic resolution from history. Short/non-Latin terms are poorly represented. Goal memories may duplicate the global selection. Some section caps remain soft if one oversized item remains; the overall provider byte limit can reject rather than recover context |
| Learning | `src/ai/memoryExtractor.ts`, `memoryLearner.tsx` exist | Neither has a call site in the live chat path. Do not describe selective automatic learning as enabled |
| Dormant learner safety | Exact normalized title/content matching, confidence reinforcement and create/update service methods | Never Learn records are excluded before matching, making the subsequent Never Learn check ineffective; a duplicate can be recreated. Same-title contradictory content is reinforced and overwritten rather than represented as a correction. Repeated extraction can inflate confidence without distinct evidence |
| Dormant extraction safety | Triggered by personal phrases and Gemini JSON output | Serializes supplied existing memories, including Never Learn records unless prefiltered by caller. No common provider deadline, common call budget or consistently redacted errors. Must not be wired into production unchanged |
| Review/control | Memory correction UI, Never Learn field/API, protected deletion | No unified review inbox for learned candidates, consent modes, tombstones preventing re-learning from older chats, or complete knowledge import/export workflow |
| Tools | `contracts.ts`, `permissions.ts`, `conversationIntent.ts`, `actionEngine.ts` | Current-turn write scope is an important safety boundary. Recognition is conservative and can ask clarification. V2 learning must not silently grant permission to create goals/Inbox items |
| Research | `researchWorker.ts`: privacy-isolated public-web objective, grounding URLs, saved findings; leased research jobs | Research is separate from normal chat and is not a continuously running general research agent. Fixed confidence 0.72 is not evidence calibration. No claim-verification ledger |
| Accountability | Durable Supabase jobs/outbox, cloud cron, quiet/cap settings, Telegram controls | Tick creates sync jobs only; Worker review branch returns without evaluation. No proactive dialogue state or evidence-sensitive evaluator. Settings alone do not enable follow-ups |
| Outcomes | Decisions have expected/actual outcome, commitments have status/due date, tasks have estimates/evidence | No unified prediction/outcome comparison or correction feedback loop tied to model/context versions |
| Model routing | `src/ai/inference.ts`: Gemini, authenticated Ollama and Workers AI; hybrid routine read-only routing; bound Worker adapter | Website and Telegram use different provider adapters. No shared measured capability matrix or robust standard/complex classifier. Do not assume local Gemma can handle complex strategy/tool use |
| Performance/cost | Context section budgets, provider timeouts, estimated monthly quotas, deduplicated execution | Actual token usage is incomplete; retries/repair calls do not map cleanly to cost reservations. Per-provider timeouts can exceed an overall request deadline when composed. Whole-account JSON reads/CAS become costly as history grows |
| Isolation | Opaque sessions, account contexts, DB proof checks, RLS/service-only RPCs, cloud job leases, owner-only Telegram | Preserve these layers. Any new index, summary, cache, source lookup, import, export and tombstone must use the same account authority. Filter before ranking and before provider submission |
| Revenue support | Goals/tasks/research/decisions can represent commercial work | No explicit prospect/pipeline/payment evidence workflow. Drafting an outreach message is not authorization to send it; payment claims are not verified revenue |
| Personal archive | Bounded TXT/Markdown/CSV/JSON chat attachments | Chat attachment support is not structured memory import. No staged parsing, selective review, provenance/conflict preview, secret rejection or safe archive policy |

## Baseline evidence

Run `node scripts/cognitive-baseline.cjs`. It uses synthetic in-memory repository fixtures only. Record its actual output alongside benchmark results; do not substitute expectations for measurements. It measures context selection and dormant learner behavior, not model intelligence.

Previously verified single-shot measurements are limited: local compact Professor greeting about 6.2 seconds; a tiny Workers AI connectivity reply about 0.7 seconds. These are different workloads and are not a comparative benchmark, p95 result, or guarantee. Full-size Ollama prompts exceeded the short routing budget, so complex/write requests retained Gemini. A fresh 15-scenario model quality comparison has not been run in this milestone.

## Highest-priority work

1. Correct provenance, Never Learn/deletion exclusion and conflicting-fact handling before enabling learning.
2. Retrieve relevant memories and conversation evidence, with explicit omissions, instead of increasing prompt length.
3. Add reviewed learning and correction controls without reviving the accidental-record-creation bug.
4. Add an evidence-backed follow-up state machine on existing cloud jobs; start owner-only and opt-in.
5. Measure quality, latency, provider attempts, tokens and cost consistently before changing model assignments.

Private personal facts in the supplied brief are not embedded in this report, source prompts or synthetic fixtures. Their import must use the owner's protected, reviewable knowledge workflow.
