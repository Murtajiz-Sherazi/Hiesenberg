# Professor partnership and scheduled conversations

Current behavior and the November 17 repair: see `docs/SEAMLESS_TRIAL.md`. The November 9 implementation notes below are historical where superseded, including website-only approval, five-minute recovery, and the earlier conversation limit.

Deployed with owner approval on 2026-11-09 from `codex/proactive-professor`. The production migration, website and Worker are live; owner accountability is enabled.

## Behavior

The shared relationship contract in `src/ai/partnership.ts` establishes initiative, constructive disagreement, adaptive professor/mentor manner, recognition of progress and owner final authority. Every supported AI record mutation creates a reviewable proposal; reads remain automatic. Manual user edits remain under the user's control. Conversation history and internal review tracking persist automatically.

Use Professor → Approvals to approve or reject an exact proposal. Existing Golden Key verification remains required; never send the key to Telegram. Approval executes and records its receipt atomically. Replays fail. Nested proposals refer to parent approval IDs: approve the parent before its child. Deletion retains scope-digest checks. Conversational yes alone is not backend authorization. Professor can suggest changes conversationally without writing records.

The existing five-minute Telegram sync cron evaluates contextual follow-ups when the deployment flag and owner settings permit. Reviews retrieve current goals and the linked conversation, including bounded older commitment exchanges and nearby answers. The model may choose not to send and has no mutation tools. A specific question, blocker, due commitment or progress observation must justify outreach. Silence alone is not evidence of avoidance.

Normal unanswered questions wait four hours; urgent questions can be followed up after two. The configured minimum interval may lengthen either. After an initial question plus two unanswered follow-ups, outreach stops until a reply. Quiet hours, work windows, days off, pause/snooze, daily cap, existing AI allowances and a durable hourly review reservation apply. New defaults: Dubai, 09:00–22:00 work window, 00:00–08:00 quiet hours, six messages/day, 120-minute minimum spacing, no assumed days off. Existing saved settings are preserved.

The migration appends proactive history and queues Telegram delivery atomically, rechecking account/link authority, settings, revision, delivery uncertainty, cap and interval. Intervening workspace changes reject generated drafts and cancel queued stale questions. Only confirmed delivered questions count toward unanswered outreach; queued/cancelled drafts are excluded from review dialogue. Delivery claims recheck work/quiet hours. Unknown network outcomes are not replayed. Proactive history is excluded from ordinary mirroring to prevent duplicates.

## Activation and rollback

1. Apply `20261109105522_professor_accountability.sql` to isolated staging and verify there. It preserves state and does not enable follow-ups.
2. Deploy the matching website and Worker with `HEISENBERG_ACCOUNTABILITY_READY=false`. Staging keeps this off; production is explicitly enabled after the approved rollout. Production deployment/migration requires owner approval.
3. After acceptance, set `HEISENBERG_ACCOUNTABILITY_READY=true` in both website environment and Worker configuration, then redeploy. In Connect Telegram, review settings and enable proactive conversations with owner verification. Verify a real scheduled message, receipt and reply before calling live delivery verified.
4. `/pause` disables follow-ups, `/snooze` pauses for two hours, `/resume` resumes configured follow-ups. Unlink revokes cloud access. Commands do not bypass the deployment flag.

For rollback, disable owner settings and both flags first, then revert app/Worker code if needed. Preserve additive tables, history and receipts; never reset data. Any separately reviewed schema rollback must remove the stale-cancellation trigger before its function. Reactive Telegram chat retains its existing path.

## Validation and limits

Disposable PGlite fixtures test real PostgreSQL semantics: idempotent migrations, atomic history/outbox, stale revisions, no-op cooldown, pause, uncertain delivery, stale cancellation and restricted RPC privileges. Model stubs check source evidence and absence of mutation tools. Browser tests check activation gating, settings and desktop/mobile layout. Existing authentication, isolation and deletion coverage remains.

Local tests do not prove live model judgment, Worker execution time or production delivery. The existing 300-message conversation limit remains: history is preserved, review stops when full, and no rollover is introduced. Retrieval is bounded, not unlimited memory. Free service quotas/outages may delay delivery. Commitment interpretation can be imperfect; ambiguous dates should prompt clarification.

## Production checkpoint — 2026-11-09

- Website: https://hiesenberg-ashy.vercel.app; deployment `dpl_6uPZ2XWwBKNZnEhJngP2dqbc1fUn` is READY.
- Worker: `heisenberg-omnipresence`, version `acd5489c-f642-4125-9912-45f0c98f907e`, five-minute cron deployed.
- Migration verified in isolated staging and applied to production. Personal state stayed at revision 147 with its pre-migration digest unchanged through activation.
- Both deployment flags and the owner setting are enabled. Dubai 09:00–22:00 work window; 00:00–08:00 quiet; six/day; minimum 120 minutes. Legacy unrequested Tuesday day off removed at activation.
- Live checks: website login 200, unauthenticated account API 401, Worker database readiness 200/authorized, existing Telegram webhook matches production with no pending updates, wake accepted and sync completed. Free Workers AI returned valid structured JSON for a synthetic review. No synthetic Telegram message or user goal was created.
- The first review is eligible around 16:40 Dubai on 2026-11-09, based on the latest recorded conversation at 14:39. No real proactive delivery or subsequent user reply was observed during rollout; do not represent those as verified.

## Delivery repair — 2026-11-09

At 18:08 Dubai the owner reported no follow-up. The cron was active and reviews had reserved usage, but the AI adapter rejected chat-completion-shaped responses because it only read the native response field. The adapter now accepts native text and choices[0].message.content (including text parts), with regression coverage through the authenticated inference endpoint. Tool-call payloads are never executed or accepted as text.

The Worker now bounds model inference to 45 seconds and reports safe provider failure categories and review stages, without logging prompts or response content. A manually triggered overdue review using the real account context generated and queued a contextual message; the normal delivery Worker recorded Telegram message 33 as delivered at 18:19:08 Dubai. This verifies a real reviewed message and delivery, not a synthetic test notification. Subsequent natural cron generation and the owner reply remain separate observations.

Repair Worker version: af81bfaf-4409-426e-b20c-0dcb274a946c. Typecheck and all 69 tests passed. No website release, goal/task mutation or schema change was needed for this repair.
