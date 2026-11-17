# Portfolio conversation trial — November 2026

## Owner agreement

The owner wants a general-purpose conversational partner with initiative, not a task dashboard with a chatbot. Priorities are thinking, natural conversation, speed and memory. Ordinary replies should normally take 10–20 seconds or less. All infrastructure and inference remain free-only; no paid activation/fallback is authorized. The bounded trial uses the real portfolio goal after basics are verified.

Conversations, commitments, decisions and relevant preferences persist automatically. Changes to managed records require approval of the exact proposal. In the linked conversation, yes/save it can approve ordinary changes; deletion and sensitive changes retain website step-up. Professor challenges constructively but respects the final decision. Accountability includes preparation, reminders during execution, evidence and outcome checks, and capacity-aware replanning proposals. It is not the purpose of every conversation.

## Diagnosis

Live preflight on November 17 showed inbound jobs averaging 332 seconds, a persistent sync backlog, and one uncertain proactive delivery from November 9 blocking all future reviews. Reviews repeatedly loaded account state outside a shared transaction. Mirroring checked every historical message with a separate RPC on every sync and never advanced the cursor. Foreground inference shared the same account-wide lease as background work. The long system prompt and narrow recent history also harmed everyday interaction.

## Repair

- Two-second durable ingress debounce merges short bursts, preserving the combined input. A correction supersedes in-flight inference and revokes its state-write authority. `/stop` cancels outstanding work and queued replies. Large bursts exceeding the existing 8,000-character input bound stay separate rather than being silently truncated.
- Conversation preempts background work. Batch mirroring enqueues replies and advances the cursor in one RPC, retaining delivery deduplication. Recovery cron runs every minute. Typing pulses and an explicit retry notice replace silent waits. Provider inference has a 20-second deadline.
- A compact general-purpose identity replaces the long manifesto for ordinary conversation. Compact tools/context, relevance-based history retrieval, and transaction-scoped reads reduce overhead. Deeper conversation remains available without changing the underlying free model.
- Source-linked internal dialogue notes retain user statements and model-derived preference/commitment/decision notes, marked unverified. Literal source excerpts provide continuity even if the model omits notes. Corrections can supersede current keys; privacy exclusions are checked before storing/retrieving. Notes are bounded and do not execute actions.
- Proposal text includes runtime-rendered exact change details. Approval is bound to the previous assistant proposal, account, thread, source message and SHA-256 digest. All ordinary actions in a plan commit atomically, including parent/child references. Altered/stale/cross-thread proposals and incidental agreement fail closed. A sensitive proposal cannot be authorized with a conversational yes.
- Old uncertain sends remain uncertain and are never replayed, but stop blocking distinct new follow-ups after two hours. Recent ambiguity still enforces a cooldown. Failed reviews record safe outcome/error categories and retry eligibility after five minutes. Three unanswered contacts within 24 hours limit nagging while permitting a fresh next-day review.
- Existing histories remain preserved. The active conversation bound increases to 1,200 messages, with bounded retrieval and existing storage quotas; this is not unlimited or perfect memory. Full archival pagination remains future work.

## Verification

Disposable PostgreSQL fixtures exercise burst coalescing, debounce, background preemption, stale-write rejection, cursor advancement, stop, uncertain-delivery recovery and restricted RPC privileges. Conversation fixtures exercise exact approval, alias dependencies, atomic rollback, source/digest checks, secret exclusion, memory correction and automatic continuity without model metadata.

An initial synthetic full-pipeline benchmark against the real free AI provider measured 4.2s, 6.8s and 15.7s for portfolio discovery, refinement and a concrete proposal. The last generated one goal, two mini-goals and three tasks; conversational approval saved them only inside the disposable fixture. These timings do not include live Supabase and Telegram overhead and are not a production SLA. Production job metrics record processing time after deployment.

Next.js was patched within 16.4 to resolve the build's security warning; npm reported zero known vulnerabilities. Authentication and production browser acceptance use isolated fixtures. No production trial goal, tasks or deadlines are seeded without an agreed plan.

## Trial decision

The week starts when the owner confirms that ordinary Telegram conversation, source continuity and unattended follow-up actually work. Judge whether the owner naturally chooses Heisenberg, whether he remembers agreed context, whether short bursts produce coherent replies, and whether useful follow-ups happen without supervision. A synthetic message or one manually triggered delivery does not prove this. If free-only inference quality/reliability cannot meet the needs, report that explicitly rather than masking it with reminders.

## Rollout and rollback

Apply `20261117133510_seamless_conversation.sql` to the existing isolated staging database, verify it preserves state and RPC restrictions, then obtain production authorization before applying it to the live project. Deploy matching Worker and website together; both use the existing Workers AI provider with free-only guards. Keep goals, credentials and history intact. Store the owner's agreed trial preferences as external-owner dialogue context, not as a fabricated Telegram message or approved goal plan.

Before rolling back, pause accountability, stop the new Worker and review active leases. Do not restore an older state snapshot or replay uncertain sends. The database changes are additive but older Workers do not use batching/cursor updates; rolling back code reintroduces the queue bottleneck. Prefer a forward fix.

## November 17 production verification

The owner explicitly approved the production rollout in this chat. The migration preserved personal state at revision 186 and its digest before the separately authorized preferences write. Both web and Telegram now use the free-only Workers AI route, without Gemini or Ollama fallback. Worker version `f0feff44-98fa-42ee-adfd-6a97fb46e4c4` deployed with the one-minute recovery cron.

A natural cron review generated and delivered Telegram message 70 at 18:10:43 Dubai on November 17. No manual wake or injected user message was used for this verification. The old uncertain receipt remains uncertain and was not replayed. The latest sync completed and recorded 1,134ms processing time. This is a sync measurement, not a claim about foreground reply speed.

All 75 tests, production build, 240 authentication HTTP checks and desktop/mobile browser acceptance passed. A further synthetic free-provider run measured 4.5s, 12.3s and 11.6s; exact conversational approval saved the fictional plan only in the fixture. Memory recall passed in 4.0s. Real-user thinking quality, live turn latency and sustained unattended behavior remain the purpose of the trial. No real portfolio plan, tasks or dates were created.

Final website deployment: `dpl_3eRVqGDeGMMKf3me3vvkiH76ZZqS` (READY), with matching conversational-approval instructions. Live checks passed: Worker readiness 200/authorized; website login 200; unauthenticated account API 401; Telegram webhook matches production and has no pending updates. The synthetic timing measurements remain distinct from live foreground latency, which must be evaluated on the owner’s next turns.

## November 18 execution-capability repair

The owner reported a false claim that Professor could not create goals. The relevant saved conversation was in the website, where the new proposal path had mistakenly been enabled only for cloud/Telegram turns. Both authenticated channels now use the same proposal capability check. A bounded repair pass detects unsupported denials of the implemented goal backend and explicit record requests that returned only prose. It preserves the approval boundary and never fabricates completion or claims unsupported external account registration.

Regression tests cover web and Telegram refusal recovery, exact proposal creation, persistence only after approval, and distinguishing LinkedIn registration from a task about LinkedIn. All 77 tests and the production build passed. A real free-provider benchmark with an earlier false denial in synthetic history produced goal/mini-goal/task proposals in 9 seconds, then persisted one of each only after conversational approval in the disposable web fixture. Production records were not created as part of the benchmark. No schema change was needed.
