# Quality pass — 23 October 2026

This release addresses confirmed reliability problems and the owner's reported AI latency and long-lived login. It preserves the dark slate/champagne appearance, saved records and existing Golden Key. No database migration, production data reset, new paid resource or credential rotation is included.

## Changes

- Default Fast Gemini reasoning, with Balanced and Deep choices. Compact tool declarations reduce prompt formatting overhead. Chat and manual research share bounded provider fallback.
- A successful saved reply remains successful if approval/dashboard refresh fails. Independent thread metadata requests run concurrently; stale refreshes cannot replace a newer selected conversation.
- Navigation no longer reloads the whole dashboard. Concurrent identical GETs share only the active request; settled results are never cached. Scroll bookkeeping runs at most once per animation frame. Calendar report requests stop observing after the first visible fetch.
- Signed sessions expire after 15 minutes without renewal and eight hours absolutely. Sessions bind to browser user-agent and Vercel's trusted client IP. The open page locks after 15 minutes without interaction, preserving in-memory drafts. Active-page checks renew valid sessions. Old 30-day cookies are intentionally rejected: existing owners sign in once with their unchanged key after deployment.
- Golden Key step-up verification and login use separate atomic distributed Redis rate-limit buckets, so normal approvals do not consume login attempts. Protected and destructive actions still require owner verification.
- Explicit TXT/MD/CSV/JSON attachment support reads local text into the draft. Nothing is sent until Send. File size is bounded at 64 KB and the complete message at 8,000 characters; oversized content is rejected without truncation.
- Completed research jobs no longer consume active queue capacity. Existing history remains saved.

## Validation

- Production Next.js build and TypeScript check.
- Unit regressions cover signed-session expiry/binding/renewal, attachment limits, request deduplication, rate-limit separation and research queue history.
- 228 HTTP authentication checks against disposable local services.
- Production browser suite uses synthetic data only: goal/task workflows, evidence, persisted chat failures, successful chat during refresh failure, attachments, lock/unlock draft preservation, reports, approvals, calendar, mobile/desktop, reduced motion, constrained-device and WebGL fallback behavior.
- Desktop/mobile chat and lock screenshots inspected.
- One synthetic empty-workspace Gemini Fast request returned CONNECTION_OK with zero actions in 2,306 ms. This is a single measurement, not a latency guarantee; no production user records were used.

## Remaining limits and follow-up work

- Provider outages, quotas and network latency remain outside application control. Responses are not streamed; Deep reasoning and fallback can take longer. There is no latency SLA.
- Suspicion uses deterministic session checks, not an AI anomaly detector. A mobile IP change may ask for the key again. User-agent/IP binding does not detect a stolen token used with an identical fingerprint.
- Logout clears the browser cookie; this stateless system does not centrally revoke every copied token. Such a token remains bounded by its signed expiry and browser/IP binding. A durable per-session revocation system remains future security work.
- The production app remains the existing single-owner workspace. The separate multi-account PR is not part of this release and must not be represented as deployed.
- PDF, Office, images and audio are not supported by text attachments. Full file storage, parsing and malware scanning remain separate work; they are not proven to require payment.
- Research remains manually triggered. Closed-browser scheduled jobs/notifications are not implemented. Conversation/context and daily AI budget limits remain in place to bound usage.
- The saved timezone preference is not consistently applied across all views, which currently use browser-local time. Preference writes are separate requests, not an atomic bundle. These are remaining product issues, not money blockers.
- The repository uses a JSON document with optimistic concurrency in Supabase. It is safe against tested concurrent writes but will need a different storage design for large multi-user workloads.
- No paid upgrade was needed or purchased. No unfinished item above is being attributed to the user's spending restriction.

The regression suite demonstrates tested workflows, not the absence of every possible bug. Production acceptance still requires the owner's existing key; it has not been requested or printed.
