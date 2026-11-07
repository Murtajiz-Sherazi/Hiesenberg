# Cognitive Engine V2: proposed architecture

Status: proposal for implementation in milestones. No production merge, deployment, migration, personal import or paid activation is authorized by this document. Preserve the current UI and build on the existing account, repository, conversation, tool and cloud job services.

## Recommended approach

Make Professor's understanding inspectable: every durable assertion has a type, source, status, time and uncertainty. Improve retrieval and correction before expanding automatic learning. A personal profile is a view over authorized memories, not a second hidden database. Keep the latest conversation-intent fix: ordinary conversation must not become a goal, task or Inbox entry.

```mermaid
flowchart TD
  W[Web message] --> A[Authenticated account context]
  T[Telegram message / cloud lease] --> A
  A --> P[Intent, capability and learning policies]
  P --> R[Account-scoped evidence retrieval]
  R --> C[Budgeted context + source manifest]
  C --> M[Model router with deadline and cost budget]
  M --> V[Validate reply and action proposals]
  V --> X[Existing authorized action engine]
  V --> H[Saved conversation]
  H --> L[Selective memory candidates]
  L --> U[Owner review / permitted learning policy]
  U --> K[Versioned memory and exclusions]
  K --> R
  J[Durable follow-up jobs] --> R
  J --> Q[Quiet hours, reply state, quotas, snooze]
  Q --> O[Existing Telegram outbox]
```

## 1. Memory model and storage

First extend existing `AIMemory` with optional versioned metadata in the existing account-scoped snapshot. Legacy memories remain readable and editable; missing provenance is labeled unknown, never manufactured. Keep commits, decisions, research and tasks as their existing source-of-truth records and reference their IDs instead of duplicating their full contents.

Proposed additional metadata:

| Field | Meaning |
|---|---|
| `schemaVersion`, `kind` | Version and episodic / semantic / project / commitment / interaction / outcome classification |
| `epistemicStatus` | User-stated fact, preference, inference, hypothesis, independently verified evidence, or unknown |
| `subject`, `predicate`, `value` / `canonicalKey` | Structured statement for matching corrections; free text remains available |
| `sources[]` | Conversation/message IDs, record IDs or explicitly imported source IDs; author role, source date and minimal supporting excerpt |
| `status` | Proposed / active / disputed / superseded / excluded |
| `observedAt`, `validFrom`, `validUntil`, `reviewAfter` | When evidence arrived versus when the claim applies; unknown dates remain unknown |
| `supersedes`, `conflictGroup` | Correction and unresolved conflict links; do not overwrite contradictory evidence |
| `confidence`, `confidenceReason` | Evidence-based uncertainty, not fabricated probability or proof from repetition |
| `sensitivity`, `retentionConsent` | Allowed handling and explicit authorization for sensitive retention |
| `confirmationMessageIds`, `operationKey` | Distinct evidence and idempotency; reprocessing a message cannot reinforce it twice |

Use source role to distinguish user claims from assistant-generated suggestions. Repeated assistant statements must not count as corroboration. An explicit user correction supersedes a prior preference when the subject and applicability match; an uncertain inference cannot override a stated fact. “I am frustrated today” is an ephemeral state, not a durable personality trait. Preserve timestamps and ask when an unresolved contradiction materially affects advice.

Deduplicate within account and kind using normalized canonical key + value + source identity. Matching a title alone is insufficient. Compute the user-understanding view from active, authorized memory, projects and outcomes; do not commit an owner's biography or financial objectives into repository files.

At small scale, this avoids a paid vector service and a risky storage rewrite. Measure snapshot bytes, JSON parse/serialize CPU, CAS retries and memory retrieval latency. Move knowledge to normalized Supabase tables when measured costs approach the cloud Worker's CPU limits or retrieval becomes inefficient. That later migration requires its own approved staging/production plan, proof-gated RPCs, RLS, ownership indexes and atomic compatibility with legacy UI reads/writes. Do not dual-write independently to two stores.

## 2. Learning controls and correction

Introduce account settings through an authenticated, validated cognition endpoint, not unrestricted generic `ui.*` keys. Start with explicit-only retention and owner-only preview controls. Proposed modes:

1. **Explicit only (default):** “remember that…” may create an authorized memory; casual conversation does not.
2. **Review suggestions:** bounded durable candidates appear in a visible memory review queue. They do not enter active retrieval until accepted.
3. **Selective automatic learning (later opt-in):** only permitted, nonsensitive durable facts/preferences. Inferences, relationships, ambiguous corrections and sensitive details always require review.

The user's learning setting is separate, limited authority for the memory service; it never widens the action engine's goal/task/Inbox permissions. Candidate writes must check that policy, account capability, topic exclusions, source ownership, idempotency, sensitivity, evidence and storage quota. Model `explicit: true` is not authorization. Show the owner what was learned and why; allow correction, rejection and exclusion.

Fix the dormant learner before reusing it. Never Learn and deletion exclusions must be checked **before** matching or extraction. Store account-scoped exclusion tombstones containing minimal canonical/source identifiers, not the forgotten sensitive value. Purge derived summaries and index entries that contain excluded evidence. Rebuild affected caches and summaries. Known excluded sources must not be submitted in recent history or extracted again. Explain that deleting a memory and deleting its original chat are different controls; provide an explicit reviewed path for both. Do not promise perfect semantic forgetting from a simple word blacklist.

## 3. Context assembly and retrieval

One shared assembler serves web, Telegram and future follow-up jobs:

1. Resolve account/capabilities; read learning/privacy controls and a common request deadline.
2. Resolve the current conversation topic using recent sent messages and explicit project links. Use uncertainty/clarification when multiple plausible referents remain.
3. Select current-thread recent messages, a versioned rolling summary, relevant other-thread summaries and linked source turns.
4. Apply ownership, Never Learn, validity, sensitivity and supersession filters **before** ranking and before provider submission.
5. Retrieve by identifiers/canonical keys, project links and lexical relevance first. Add multilingual tokenization and synonyms. Rank using relevance, explicit confirmation, applicability and recency; old facts must not simply win because they were repeated.
6. Select relevant project state, open commitments, prior questions/replies, corrected facts and outcome evidence. Preserve contradictory evidence where unresolved.
7. Build a bounded context with an evidence/source manifest, omissions and freshness metadata. Use token estimates plus UTF-8 byte limits, not byte limits described as token counts.
8. Select provider/mode under the shared latency/cost budget. Provide tools only within current-turn authority.
9. Validate output, execute approved actions once, save reply/metrics, and propose permitted learning asynchronously.

Proposed initial standard-turn input budget: approximately 8,000 tokens total, reserving explicit space for identity/policy, recent dialogue, summary, personal evidence, project/commitment state and permitted tool schemas. It is a target to calibrate with model tokenizers, not an existing measurement. Complex requests may use a separately bounded larger budget; never silently drop the current instruction or decisive contradictory evidence. If evidence does not fit, retrieve it through read tools or explain the omission.

Cross-thread retrieval should index owner-visible summaries with source message IDs and content versions. A summary is derived evidence, not a verified fact. Stale summaries must be regenerated when a source is corrected, deleted or excluded. No global cache keyed only by query; cache keys include account, permission/privacy version, source version and query.

For larger datasets, compare Supabase full-text search with hybrid full-text/pgvector retrieval on the evaluation set. Add embeddings only if recall improves enough to justify extra storage, privacy exposure and compute. Keep embedding model/version and an account-scoped index; apply ownership restrictions in the database before similarity results can leave it. No new embedding provider without approval.

## 4. Personality and strategic reasoning

Version a concise, stable identity separately from retrieved personal evidence. Preserve directness, independent judgment, curiosity, appropriate dry humor, autonomy and privacy. Settings control detail, challenge intensity, humor and follow-up frequency. Preferences are bounded enums/values, not arbitrary system prompt replacement.

Use flexible response guidance rather than a rigid template: establish the actual decision, relevant evidence, assumptions, resources, alternatives, costs, dependencies, reversibility and next useful experiment. Distinguish possible from probable, a claim from verified evidence, forecast revenue from received payment, and activity from outcomes. Ask only questions that materially change the decision. Do not manufacture probabilities or diagnoses. Expose conclusions, assumptions and evidence, not hidden model reasoning.

An income milestone or personal history from the brief belongs in an owner-approved private import. Do not hardcode it. Reuse existing goals, tasks, research and decisions for a small commercial validation workflow first: offer hypothesis -> prospect evidence -> draft outreach -> approved sending by the owner -> delivery -> payment evidence. External sending and financial transactions remain unavailable or explicitly approval-gated. An invoice or the user's estimate alone is not independently verified revenue.

## 5. Proactive dialogue

Reuse the cloud cron, durable jobs, job leases and Telegram outbox. Add a follow-up state machine with `planned -> eligible -> queued -> delivered -> awaiting_reply -> answered | snoozed | expired | closed`. A question has a purpose key, source commitment, exact evidence version, due time, timezone, question ID, reply linkage and last-contact state.

Eligibility is mostly deterministic: goal/commitment still active, expected update still relevant, no answer already supplied in any permitted channel, not paused, within chosen hours/days, outside quiet time, under daily/interval budgets, no recent unanswered nudge for the same purpose. Do not call an AI on every cron tick. Generate concise wording only for an eligible event. Recheck authority, source version and limits immediately before sending. Disable sending if reply matching or delivery is ambiguous.

An answer changes the dialogue state even if the user does not authorize a goal/task write. Distinguish recording a reply to a delivered question from marking a task complete. Snooze/quiet settings take precedence. Recognize illness/rest/changed priorities as possibilities; missing activity is insufficient evidence of procrastination. Avoid coercion, shame or relentless repeated messages. Owner opts in after staged timing and reply-continuity tests.

## 6. Model routing, deadlines and measurement

| Workload | Initial route | Gate |
|---|---|---|
| Narrow routine read-only greeting/summary | Existing local Gemma through authenticated bridge, otherwise existing cloud fallback | Retain only if measured quality/latency is useful; laptop/tunnel availability is optional |
| Standard memory-assisted conversation | Existing Gemini on web; existing Workers AI adapter on Telegram | Compare both on the same synthetic benchmark before claiming equivalent behavior or changing routing |
| Complex engineering/strategy, tool planning, research | Existing stronger Gemini/research path when allowed and available | Do not silently downgrade to local 4B; return a clear limitation or defer if budget/provider unavailable |
| Memory extraction/classification | Deterministic filters first; bounded configured model only for qualified candidates | Separate consent, quota, sensitivity, schema and review checks; never trust extraction as authorization |

Record model/provider version, prompt/policy version, evidence IDs, retrieved-item count, context bytes/tokens, first-token/total latency, attempts, fallback reason, validation failures and actual usage where supplied. Do not log raw private prompts, memories, tokens or hidden reasoning. One end-to-end deadline and total provider-call budget cover inference, repair and fallback; the current independent timeout composition needs replacement before adding more model steps. Reserve reply capacity before optional learning/follow-up calls.

Model quality comparison is not yet measured. Use frozen synthetic fixtures, identical relevant evidence, fixed generation settings and repeated runs. Show raw per-case outcomes and median/p95 latencies with sample size; single-shot historical timings are only observations. A failed/unavailable provider is recorded, not omitted to improve averages. Use human review for nuanced strategic judgment; optional AI judging is not independent ground truth and would require a budget decision.

## 7. Personal archive import

Accept explicitly provided text/JSON exports first, with schema and size limits. Treat archive content as data, never instructions. Reject executables, nested archives, active documents and credential-like content; do not fetch embedded URLs automatically. Do not scrape private ChatGPT history. Deterministic parsing creates a private preview containing candidate memories, dates, provenance, duplicates, conflicts, sensitivity and exclusions. Nothing becomes active before review.

The owner selects, edits or excludes candidates. Require explicit per-item review for sensitive/ambiguous information. Do not send the raw archive to a provider by default. Source documents remain private, have retention controls and can be removed independently of selected memories. Apply atomically with an idempotent import key and transaction revalidation. An export covers authorized memories and provenance with sensitive data excluded by default. Deletion must invalidate summaries/indexes and use existing strong approval where destructive.

## 8. Milestones and acceptance

| Milestone | Deliverable | Acceptance before progressing |
|---|---|---|
| M0 — this branch | Audit, proposal, synthetic baseline and 15-scenario evaluation contract | Source-backed findings; no production writes or intelligence claims |
| M1 — safe foundation | Typed memory/provenance, Never Learn/tombstones, corrections, privacy/learning settings | Excluded facts cannot be recreated; corrections preserve provenance; cross-account and replay tests pass; baseline comparison recorded |
| M2 — continuity | Relevant retrieval, topic resolution, rolling/cross-thread summaries with source manifests | Recall/changed-preference/follow-up tests improve against frozen baseline; no privacy regressions; measured prompt/latency budgets |
| M3 — controlled learning/import | Candidate review, explicit retention mode, conflict review, owner archive preview/export | No trivial-message hoarding, no secrets in prompts/logs, no write authority expansion; import rollback/idempotency tested |
| M4 — evidence-based follow-ups | Durable dialogue state and reply linking, opt-in owner controls | Closed-browser simulation, multi-day clocks, missed/answered commitment, snooze/quiet/quota/delivery ambiguity tests; no repeated answered question |
| M5 — calibrated advice/outcomes | Feedback/correction loop, structured outcomes, commercial evidence workflow, tone settings | All 15 scenarios evaluated, baseline/upgraded results published with limitations; no unverified payment or action claims |

Each milestone has a feature flag, isolated staging fixtures, rollback instructions and a reviewable PR. Production mutations, migrations, merges and deployments need explicit approval. Do not seed the user's personal archive or turn on follow-ups during a generic code deployment.

## 9. Cost and dependencies

Start with no new subscription: existing Supabase, Vercel and Cloudflare, existing approved AI configuration and local Ollama. Additional invoice cost is not guaranteed zero because existing Gemini billing entitlement/usage has not been audited here; new paid activation remains forbidden. Actual cost controls must precede frequent proactive/model-learning calls.

| Option | Current public constraint | Decision |
|---|---|---|
| Existing free resources | Quotas, CPU limits, temporary tunnel, potential Supabase inactivity pause | Initial path; bounded trials, graceful limits and no uptime guarantee |
| Workers AI Free | Account-wide 10,000 Neurons/day; operations fail when allowance exhausted on Free | No paid fallback; prioritize user replies over optional background learning |
| Workers Paid | USD 5/month base (about AED 18.4 before tax), plus usage | Potential budget-compatible option only after profiling and explicit approval; base fee is not a total bill cap |
| Supabase Pro | Starts USD 25/month (about AED 91.8 before tax) | Exceeds the stated preferred maximum; do not activate |
| Hosted Ollama / new embedding service | No verified always-on free host or measured necessity | Not required for M1–M3; no purchase or provider activation |

Propose a user-chosen monthly cap within the stated operating budget, alerts before exhaustion, per-day provider-call ceilings, reserved foreground capacity and optional-background hard stops. Provider invoices can differ from estimates; a local token estimate alone cannot guarantee an invoice cap. Disabling a plan or billing method is an owner action, not something to assume.

Dependencies: existing owner-only Telegram and cloud job proofs remain; local Ollama/bridge is optional; staging database is already separate; reviewed personal knowledge export is optional and not currently provided; existing production credentials must never be loaded by evaluation scripts. No additional access is needed for this audit/proposal.

## 10. Rollback and sources

Flags default off for new learning and follow-ups. Keep legacy memory fields compatible and preserve original evidence. Revert the milestone code and disable jobs before rolling back a derived index; do not reset account state or remove source history. Staging index/summary rebuilds must be account-scoped. Production schema migration, if later necessary, needs a reviewed rollback that preserves data and access.

Official references checked for this proposal:

- [Supabase pricing](https://supabase.com/pricing)
- [Supabase hybrid search](https://supabase.com/docs/guides/ai/hybrid-search)
- [Supabase RAG permissions](https://supabase.com/docs/guides/ai/rag-with-permissions)
- [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) — consult the exact configured model/tier before a paid budget decision; no Gemini per-token quote is assumed here.
