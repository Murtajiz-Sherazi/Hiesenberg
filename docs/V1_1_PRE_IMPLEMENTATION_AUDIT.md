# Heisenberg V1.1 — Project Omnipresence: pre-implementation audit

Prepared 7 November 2026, Asia/Dubai. Read-only service inspection and source audit; no V1.1 application code, production migration, paid resource or Argus change has been made. This document is the Phase 0 assessment, not a claim of completed V1.1 functionality.

## A. Current architecture

Heisenberg is a Next.js 16.4.3/React/TypeScript application on Vercel. The multi-account system is deployed: ADMIN, isolated USER accounts and a shared read-only fictional DEMO. Account-aware RPCs derive workspace identity from opaque, revocable session proof. Sessions have browser/trusted-IP binding, 15-minute idle expiry and eight-hour absolute expiry. Fresh key verification protects sensitive actions. The demo Professor is scripted and must remain isolated.

Supabase has normalized account, credential, session, usage, confirmation and audit tables; each account's application collections are still one JSON aggregate in heisenberg_state with optimistic compare-and-swap transactions. Private conversations are settings named private.chat.<UUID>; curated memory, goals, decisions and action receipts use the existing account repository. Requests have replay identifiers and saved failure recovery. Limits include 100 conversations, 300 messages per conversation and 8,000 input characters. This aggregate must not silently grow into an unlimited event queue.

Professor currently uses bounded Gemini requests with fallback, context selection, at most 12 recent messages with per-message bounds, Fast/Balanced/Deep options and validated action envelopes. Text attachments are supported within the input cap. Generation is not streamed. Quotas are database-enforced conservative reservations, not verified currency billing.

The existing research queue persists leases, attempts and recovery in the account document, but runs only when an authenticated user explicitly invokes /api/autonomy/tick. Check-ins and notices are in-app; there is no automatic closed-browser scheduler, Telegram adapter, bidirectional delivery service or Ollama provider. Existing leases, contracts, approvals, repository and memory selection should be reused rather than duplicated.

Production and staging use distinct Supabase projects. The account feature preview has branch-specific staging overrides and PostgreSQL rate limiting; production uses Redis. Other Preview branches may inherit shared production settings. Every new V1.1 preview and worker requires explicit environment isolation before any write test. Vercel CLI access currently needs reauthorization; Supabase and GitHub connectors work.

## B. Proposed cloud topology

Retain the existing Vercel web app and shared domain/application services. Add a dedicated Heisenberg Cloudflare Worker in the existing Cloudflare account, with its own configuration, secrets and staging/production resources. Do not edit or share Argus's deployed script, bot webhook, D1 database or secrets.

Telegram -> authenticated HTTPS webhook -> durable inbox -> shared Professor conversation service -> validated existing actions -> committed reply -> durable outbox -> Telegram. The web interface calls the same conversation service. A Cloudflare scheduled trigger invokes a narrowly scoped authenticated backend job endpoint every few minutes. The worker does routing, scheduling and delivery coordination; it does not run model weights.

Keep message content, linking ownership and application truth in Supabase. Use normalized tenant-owned inbox/outbox/job tables with unique event IDs, sequence numbers, leases, bounded retries and inspectable terminal failures. Cloudflare Queues may carry job IDs as a wake-up optimization, not the only durable record: its Free plan has 24-hour message retention. Recover from the authoritative job table after expiration. All service requests require a restricted, revocable, account-bound machine grant; never store a Golden Key as a cron credential or invent a second human login system.

A worker using a shared Cloudflare account still consumes account quotas. Apply caps and measure worker CPU use to protect Argus. Free Worker CPU is small, so route inference and heavier database work to the existing backend and benchmark the wake-up path before calling the free plan sufficient.

Vercel Hobby cron is limited to daily frequency with hour-wide scheduling imprecision. It is unsuitable for frequent accountability. Supabase Free can pause; this occurred during the latest login incident. Actual background database work may change inactivity patterns, but is not a never-pause guarantee. Free services, quotas and optional reclaimed instances cannot be advertised as an uptime SLA.

## C. Ollama feasibility

Found Argus at C:/Users/syeds/OneDrive/Pictures/Documents/ChatGPT/ARGUS 2 and GitHub Murtajiz-Sherazi/ARGUS. src/ollama.js starts E:/ARGUS/Ollama/ollama.exe on 127.0.0.1:11434 with OLLAMA_NO_CLOUD=1 and one parallel request. README/ACCEPTANCE identify Gemma 3 4B on E:, with past local tests around 35–48 seconds. These are historical Argus measurements, not current Heisenberg benchmarks. No hosted Ollama endpoint, cloud GPU/VM or model service was found in the inspected setup.

Argus's deployed cloud component is argus-monitor, a Cloudflare scheduled Worker plus argus-records D1, rotating markets on a five-minute cron. Its cloud notification success does not imply cloud AI inference. Its HTTP routes are disabled. Cloudflare does not supply a persistent CPU/GPU VM for running these weights.

Implement the provider interface and Ollama adapter without enabling it as primary until a real secured cloud endpoint passes model/tool/context/load benchmarks. Keep Gemini available. A local Ollama connection is optional development functionality and does not satisfy laptop-off operation. Never tunnel the unauthenticated localhost API publicly.

If a different cloud Ollama server exists, obtain its provider/host and a secure access route, then inspect hardware, model tags/quantization/context, utilization and service limits. Otherwise Oracle Always Free is an optional experiment, not a verified production solution: current public Always Free entitlement is 2 A1 OCPUs/12 GB, capacity can be unavailable and idle VMs can be reclaimed. Model quality/latency may be inadequate, and no existing cloud resource is assumed.

## D. Telegram synchronization

Use a dedicated Professor bot; do not replace Argus's bot webhook or consume its updates. Link only an authenticated ADMIN initially, using fresh verification and a short-lived single-use code bound to the account. Accept only the linked Telegram user and private chat. Verify the Telegram webhook secret and bound input sizes before durable acceptance; deduplicate by bot/update ID. Unlinking revokes delivery and machine access.

Recommended default is one explicitly selected Professor conversation, not silently broadcasting every private web conversation. Additional threads require deliberate selection and a clear thread label. Web sends, Telegram sends and assistant replies share persisted message IDs and ordering. Echo only newly authorized linked-thread messages; do not dump old history on first linking unless requested. Edits/deletions should not silently mutate historical chat.

Split long messages safely within Telegram's 4,096-character text bound, track part delivery and retry transient failures. Telegram sendMessage has no universal client idempotency key, so an ambiguous network failure can produce a duplicate despite application deduplication. Record uncertain delivery rather than promise exactly-once outbound delivery.

Sensitive actions initiated through Telegram stay pending until fresh confirmation in the authenticated web application. Never request the Golden Key in Telegram. Streaming may show safe conversational text as it arrives, but unvalidated tool envelopes, protected-action proposals and unconfirmed success claims must not leak as executed actions.

## E. Accountability and safety

Implement durable scheduled checks for deadlines, commitments, evidence, briefings and reviews, with account-scoped run IDs and deduplicated delivery purposes. Start disabled until the admin explicitly enables and links Telegram. Use Asia/Dubai initially; persist weekday-specific work windows, days off, quiet hours, notification caps, intensity, priority goals, pause and snooze.

Recommended initial defaults for approval: direct but respectful, six proactive messages/day, at least 90 minutes between unsolicited follow-ups, no unsolicited messages during 00:00–08:00, preserve a healthy sleep opportunity, and workday tasks sized for short windows. User-initiated chat is not blocked by proactive quiet hours. The stated 10:00–23:00 work window is provisional, not a confirmed weekly schedule. No answer/recovery need should trigger repetitive escalation; self-reported evidence must not be labelled independently verified. External GitHub evidence checks need separately scoped authorization.

## F. Preliminary cost envelope

These are architecture estimates, not an approved purchase or a billing-account inspection. Approximate USD/AED calculations use 3.6725 AED/USD; taxes, account-specific entitlements and overages are excluded.

- Existing Vercel/Supabase/Redis/Argus costs: no new charge enabled by this audit; actual current invoices have not been verified. Gemini's billing status/current spend still needs confirmation.
- Free-first development/staging: target AED 0 new infrastructure within existing quotas. A dedicated Free Cloudflare Worker/queue is potentially enough for small wake-up and delivery traffic; benchmark and account quotas must confirm it. Standard private Telegram bot messaging need not enable paid broadcasts.
- Optional Workers Paid base: USD 5, approximately AED 18.36/month, plus applicable overages. This fits the preferred range before AI costs; enabling it requires explicit approval of the base and usage policy. It does not host Ollama weights.
- Supabase Pro starts USD 25, approximately AED 91.81/month, exceeding the AED 50 preferred maximum before other services. Do not upgrade. Keeping Free retains pause/quota risks.
- Ollama cloud Pay-as-you-go has token charges despite a USD 0 subscription. Pro is USD 20, approximately AED 73.45/month, above the maximum. A capped pay-as-you-go option needs model/usage selection and explicit billing approval; no free hosted inference entitlement is assumed.
- Oracle Always Free VM is conditional AED 0 if capacity, verified account limits and eligibility permit. It has reclamation/performance risks and is not guaranteed available. No paid VM, trial conversion, GPU, extra storage or billing activation is authorized.

A genuine always-available, self-hosted Ollama plus non-pausing database has not been demonstrated within AED 15–50. A quota-limited, laptop-independent cloud service using the existing Gemini integration is the practical initial candidate while Ollama options are evaluated.

## G. Access and approval needs

Cloudflare and Vercel need secure reauthorization before cloud changes. GitHub/Supabase access is available. Confirm a separate cloud Ollama server exists, or accept that the found setup is local. A dedicated Telegram bot token must be entered through a secure local prompt/provider secret, never chat. Owner must eventually press Start and authorize linking; unattended work cannot perform private account acceptance on the owner's behalf.

Confirm permission to create isolated Free Heisenberg worker/queue resources in the Cloudflare account and apply additive migrations only to the existing staging Supabase. Do not change Argus resources. Grant only narrow provider and bot access. Ask once for the desired release scope: feature branch/PR/staging only (brief default) or explicit later production release approval. No production mutation or paid upgrade is assumed from the brief.

## H. Milestones and validation

1. Record decisions/access, branch from current main and verify V1.1 Preview overrides. Inventory current data without dumping private content.
2. Extract the shared processing service and provider interface; preserve action receipts, limits and permissions. Add streaming with safe action-result gating and reconnect recovery.
3. Add migration-backed message transport, revocable linking and worker grants. Implement Telegram adapter and incremental web synchronization.
4. Add the durable scheduler, admin accountability controls, time-zone logic, quiet-hour/pause enforcement, caps and failed-delivery diagnostics.
5. Test provider cancellation/fallback/tool contracts, webhook authentication/replays, tenant isolation, ambiguous delivery, link expiry, job restarts, overlapping runs, DST/date boundaries, quiet windows and caps. Preserve existing domain/browser tests.
6. Deploy isolated staging worker/app, use a dedicated staging bot, verify owner linking, real Telegram round trips and laptop-independent execution. Benchmark cold/warm latency and concurrency. Without a secured cloud Ollama service, mark its cloud/load acceptance blocked and keep it disabled rather than simulate success.
7. Prepare PR, environment guide, exact monthly estimate and rollback/recovery steps. Revoke machine/bot grants and disable schedules on rollback; preserve tables and messages. Stop before production migration/merge/deployment unless explicitly approved after the reviewed staging result.

## Primary sources checked

- https://vercel.com/docs/cron-jobs/manage-cron-jobs
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/queues/platform/pricing/
- https://supabase.com/pricing
- https://docs.ollama.com/api/authentication
- https://ollama.com/pricing
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://core.telegram.org/bots/api
- https://core.telegram.org/bots/faq
