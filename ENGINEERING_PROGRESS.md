# Heisenberg V1 engineering progress

## Release boundary

Work from `98c09f7` on `feature/heisenberg-v1-reliability`. Main and production must remain unchanged until owner approval. No production database writes or schema migrations are part of this work. Untracked `Favorites/` belongs to the owner and is excluded from commits.

## Audit and baseline

- Next.js App Router: one client dashboard, login, 46 API route files. `src/proxy.ts` gates all private pages/APIs. Golden Key scrypt verification, signed 30-day cookies, Redis-backed login limits. No Supabase Auth or multi-account model.
- `HeisenbergService` (8,956 lines, much blank spacing) validates domain workflows. `domain/entities.ts` defines goals → milestones → weighted tasks, proof, activity, commitments, ideas, inbox, research/findings/sources, decisions, memories, patterns, experiments, approvals, overrides, notifications, interventions, health snapshots, security/audit/recovery records and settings.
- `progressEngine` computes weighted completion; `accountabilityEngine` computes explainable pressure and health. The UI parser fails to read the actual `{goal: {progressPercent}, miniGoals}` response. Completed task counts in storage are separate from this display defect.
- `JsonFileRepository` actually uses Supabase REST, a single owner JSON document and a revision-checked RPC; there is no file fallback. Each method independently reads/writes, so a service-level read/modify/write and queue claim can still overwrite stale application values despite CAS. `InMemoryRepository` is a test adapter.
- AI: `openaiClient` calls Gemini REST, builds context, parses action envelopes and calls `actionEngine`. `tools.ts` advertises more actions than the executor implements. `permissions` fails to route `require_approval` to pending approvals. Generated prose is shown before it has been reconciled with execution results. Context/history are unbounded. Memory extraction/learning helpers are not integrated into the chat path.
- Chat lives only in React state. The composer needs explicit Enter/Shift+Enter behavior. No approvals interface. Research UI calls lowercase `/report`, but only uppercase `/Report` exists. Background research is a manual POST endpoint; no scheduler, lease recovery or reliable retry path.
- The existing ivory marble/oxblood/gold UI already includes a gyroscope, clock, responsive rules and reduced motion. Preserve these while fixing workflows; login still uses green styling. Dashboard silently converts API failures into empty datasets.
- Existing tests: `scripts/auth.test.cjs` and production HTTP `scripts/auth.integration.cjs`. Baseline build PASS; 3 authentication groups PASS; 180 private-route HTTP assertions PASS. No existing domain, persistence, action-contract or browser regression suite; no CI workflow.

## Milestones / implementation sequence

1. Foundation: document route inventory, verify service connectivity read-only, add domain/persistence/AI regression harness and CI; retain fail-closed authentication.
2. Goals: authoritative progress parsing, consistent transactional reads/writes, completion idempotency, task/goal editing and regression tests.
3. Professor: protected persistent conversations, bounded history/context, validated/action-confirmed results, approvals UI with Golden Key step-up; no fictional completion.
4. Intelligence: expose existing accountability, ideas/decisions/memory/pattern functionality with truthful limits; expand tests and safe editing.
5. Research: fix route casing, readable sourced reports, manual worker timeout/recovery; automatic scheduling remains unavailable until configured and verified.
6. Visual polish: preserve marble identity, remove remaining green login palette, keyboard/mobile accessibility, usable persistent Professor workspace.
7. Hardening: notifications/reports, authenticated browser smoke tests, build/CI and feature-branch push; verify preview if hosting access is available. Owner approval remains required for main.

## Unverified external requirements

Supabase RPC permissions/write behavior, live Redis limits, live Gemini generation, multi-device persistence and Vercel preview/production behavior need separately recorded results. Never infer these from a successful build. Authenticator 2FA, per-session revocation and automatic background scheduling are not yet implemented. No paid services may be provisioned without approval.

## Verified implementation checkpoint — 2026-10-18

Implemented on the feature branch (not a production release):

- Foundation: 103-module source/route inventory; regression/HTTP/browser harness; least-privilege GitHub Actions checks; Next.js security update to 16.3.8 with compatible sharp/source-map-js patches; zero reported production dependency vulnerabilities.
- Goal reliability: snapshot dashboard, correct weighted progress decoding, legacy weight defaults, empty/removed/reopened-task handling, repeated completion idempotency, goal/milestone/task editors, text proof capture, and auditable lifecycle requests.
- Persistence: request-local AsyncLocalStorage transactions, CAS-only retry (3 attempts), per-action savepoint rollback, atomic domain/audit commits, fail-closed collection validation, preservation of unknown JSON fields. No schema changes and no production database writes were made.
- Professor: cloud-stored titled conversations, timestamps/search, saved failed messages and stable-ID retry, bounded context/history/output, truthful action receipts, matching advertised/executable contracts, replay ledger, low-cost daily budgets, safe Markdown subset, Enter vs Shift+Enter, expandable workspace and rename preference.
- Authorization: visible pending approvals, rate-limited Golden Key step-up, expiry checks, atomic approval/execution/audit, replay rejection. Private settings namespaces cannot be edited through the generic settings API. Overrides also require step-up. Mutation origin checks use the browser-facing host; security headers prevent embedding and content sniffing.
- Intelligence: deterministic Reality Check, priority-weighted pressure, recorded baseline comparison with UNKNOWN when data is absent, pattern evidence labels, hypothesis-only AI pattern creation, idea capture/on-hold/archive/restart, atomic idea-to-goal conversion with a 24-hour first action and 3-day review, memory correction, decision outcome recording, activity history, saved monthly snapshots and deduplicated daily in-app check-ins.
- Research: lowercase route fixed, current/saved evidence digests, evidence/source capture, explicit manual execution, queue capacity preservation, atomic claims, leases, timeout, stale-worker exclusion and bounded retry/backoff. No scheduler or paid service was provisioned.
- Visuals: preserved marble/oxblood/gold identity, gyroscope, clock and reduced-motion behavior; removed remaining green login palette; responsive persistent chat. Desktop/mobile screenshots were inspected in `artifacts/` (ignored, synthetic data only).

### Checkpoint test results

- `npm run build`: PASS on Next.js 16.3.8.
- `npm test`: 20 test groups PASS (authentication, progress, persistence, concurrent writes/completion, rollback, AI contracts/replay, protected execution, conversation recovery, queue claims, reporting/check-ins and step-up rejection).
- `node scripts/auth.integration.cjs`: 224 private API HTTP checks PASS; missing Redis fails closed.
- `node scripts/browser.integration.cjs`: PASS for goal/milestone/task creation, completion/reopen/refresh progress, evidence, persistent failed conversation, Shift+Enter, report route, saved monthly report, daily notification deduplication, idea conversion, memory correction and mobile overflow/runtime checks. These use a disposable mock, not production Supabase.
- `npm audit --omit=dev`: zero vulnerabilities.
- Live read-only Supabase check: HTTP 200, owner row present. No personal record contents printed.
- Live Gemini model lookup: HTTP 200. One synthetic generation (maximum 16 output tokens) returned text, HTTP 200. No application data was sent.
- Local Redis: NOT CONFIGURED. Live Redis throttling and real owner step-up remain unverified.

### Architectural boundaries / unfinished acceptance items

This checkpoint is not full V1 acceptance. Preserve the single JSON document initially; monitor growth before expanding retention. Conversation/action/audit growth still needs a tested retention or incremental migration strategy. The fake REST adapter proves application logic, not production RPC grants or multi-device write behavior.

No automatic worker schedule, closed-browser notification delivery, authenticator 2FA, per-session revocation, destructive data export/deletion, protected conversation deletion, real file uploads, configurable idea timing UI or tested backup restore is claimed. Idea phases are observational/manual; monthly reports cannot reconstruct unrecorded historical state. The original large service and identity modules remain; new responsibilities were extracted into focused modules rather than blindly replacing them.

### Next exact actions

1. Push the verified feature branch and open a draft pull request. Record CI and preview results below.
2. Verify GitHub checks against Linux/Node 24 and resolve any platform-specific failures.
3. Inspect the Vercel preview status. Use a separate test Supabase/Redis configuration before any live write acceptance tests; do not insert synthetic records into the production owner document.
4. Verify live login/step-up, successful chat/actions and cross-device persistence on the isolated preview. Confirm backup coverage and practice restore in an isolated project.
5. Continue the deferred milestone work above; only request production release approval after the acceptance gates are satisfied. Never merge main implicitly.

## Remote verification and protected preview handoff

- Draft review: https://github.com/Murtajiz-Sherazi/Hiesenberg/pull/1 (unmerged).
- Source checkpoint `54f5ad1`: GitHub Actions run 39072930271 completed SUCCESS, including Linux Node 24 install, regression tests, production build, HTTP auth checks and Chromium browser workflows. Vercel deployment AjQj9G8d3bLEt7UYWDzwtM9ttbjK reported SUCCESS/Ready.
- Preview alias: https://hiesenberg-git-feature-heisenberg-v-5dcc77-murtajizali5477-2328.vercel.app . Opening it redirects to Vercel SSO; live application smoke checks are blocked by sign-in. Protection was not disabled or bypassed.
- Requested owner input: sign into the protected preview and confirm whether Preview uses isolated Supabase/Redis. Until confirmed, remote checks must remain read-only. Local Redis is absent; do not infer live Redis configuration from that fact.
- Final review fix: deduplicated AI actions now bind every alias to the original confirmed object, so dependent milestone/task creation can safely reference a repeated alias. Added a regression. Local `npm test`: 21 groups PASS; production build PASS after this fix. This follow-up does not merge main.
- Main remains `98c09f7`; the production database was never written or migrated. Only the owner's unrelated `Favorites/` folder remains untracked.

Resume at preview authentication/environment isolation, then run the acceptance matrix against disposable test storage. Continue the deferred features listed above before declaring full V1 acceptance. Do not treat a green deployment status as a successful live workflow test.


## Continuous workspace feedback — October 18

- Implemented all six browser comments on the existing feature branch: continuous sections with smooth navigation and scroll activation, local HH:MM:SS clock, large monthly activity calendar with record links, projected 3D pressure pies with keyboard/hover drill-down, centered H and orbiting electrons.
- Calendar uses existing saved creation/start/completion timestamps in the browser timezone; it does not reconstruct missing historic timestamps. Reopened tasks whose completion timestamp was cleared do not retain a completion sticker.
- Pressure slices represent remaining task weight multiplied by (1 + pressure/100). Milestones use the existing accountability engine on their own task subset with their deadline or parent deadline. Empty/completed workloads show an explicit empty state.
- All 21 unit/security groups pass. Production build passes. Disposable-database Chrome regression passes, including live clock ticking, keyboard chart drill-down, task/research calendar links, scroll activation, existing record editing/completion/chat/report workflows and mobile overflow. No production database writes or schema changes.


## Immersive frontend redesign — October 20

Dedicated branch `feature/immersive-3d-rebirth` starts from `766447d`. See `docs/IMMERSIVE_REDESIGN.md` for the audited workflows, references, visual plan, test evidence and limitations. Added Three.js orbital sculpture, local motion/trail settings, spatial chapters and history-aware navigation, self-hosted OFL fonts, redesigned calendar with week/day/timeline and real deadlines/decisions/reports, fast capture, goal gallery, searchable archive and saved-completion exploration. Existing APIs/backends/authentication and production data are unchanged. Local build, 23 test groups, 224 HTTP auth checks and expanded desktop/mobile browser acceptance pass. New preview and remote checks must be verified before handoff. This is not a merge or a claim that the deferred backend V1 mission is complete.

Remote redesign acceptance: source `c2c0291`, Linux run `39332035760` all SUCCESS; Vercel deployment `DuvGtXKffm38FfWoRnPG51GjVEBN` verified Ready with the same source. PR #2 now targets main because read-only remote inspection confirmed the owner's earlier PR #1 merge (`3de287b`). The agent did not merge anything. Stable redesign preview: https://hiesenberg-git-feature-immersive-3d-30c6f4-murtajizali5477-2328.vercel.app/ . Deployed login inspected; live data writes and physical-device acceptance remain for owner review.

## Dark slate palette and edge Professor access — October 20

Implemented the owner's follow-up on the redesign branch: slate #171c23 background, brighter raised surfaces, soft silver text, rose actions and warm gold accents across the workspace/login/calendar/chat/forms. Added an unobtrusive full-width bottom Professor banner: faint at rest, revealed on hover or keyboard focus, opens only on activation, and more visible with a coarse/touch pointer. The rest of the viewport remains click-through. Existing API/AI permissions are unchanged.

Verified production build and full disposable-data browser suite. Added browser checks for slate body/chat backgrounds, banner viewport width, faint/hover/focus states, keyboard opening, and touch discoverability. Desktop, calendar and mobile chat screenshots visually inspected. Audited src/ai/contracts.ts, permissions.ts and actionEngine.ts plus protectedActions.ts: ordinary app record actions may execute without a separate approval prompt; full-goal completion/reopen/hold/resume require Golden Key step-up. No laptop/files/GitHub/Vercel tools or always-on autonomous scheduler are implemented in Professor's runtime.


### Production readiness and owner-approved fresh start — October 20, 2026

- Added content deletion to the Professor action allowlist. Each deletion is a proposal only until Golden Key step-up approval; the UI shows affected collection counts and irreversibility. Descendant scope is hashed at proposal time and checked atomically on approval. Changed scope, rejection, expiry and replay cannot delete records. Settings, credentials, approvals and security logs are outside the AI deletion allowlist.
- Added an explicit operator-only fresh-start script with dry-run counts, snapshot digest, compare-and-swap and verification. It does not change credentials, environment variables or database schema; removes business records, chats, reports, action receipts and research queue, retaining preferences/access configuration and one reset receipt.
- Live Gemini test used isolated synthetic storage: response, goal creation and deletion proposal passed; no production context sent. Build, 25 unit/security groups, 224 HTTP authentication checks and desktop/mobile browser workflows passed.
- Owner explicitly approved production deployment and clearing existing test workspace data in chat. Deployment and reset are executed separately after verification.


### Multi-account Golden Key foundation — October 20, 2026

Implemented on codex/multi-account-golden-keys, pending owner review and isolated hosted staging. Existing owner state and legacy Golden Key are preserved by the migration; no remote migration or production write was performed. Added normalized account/credential/session/usage/admin-confirmation/audit tables, session-derived database RPC ownership, all-route account context, scoped Professor actions/queues, admin management with fresh key verification and exact scoped reset confirmation, read-only fictional demo with session-local scripted Professor, and independent user workspaces.

Local gates passed: production build; 27 unit/security groups including real embedded PostgreSQL migration/isolation tests; 232 private API HTTP checks; existing desktop/mobile 3D/calendar/clock/chat/evidence regressions; complete real-PostgreSQL multi-account production HTTP/browser acceptance with 57 demo mutation paths refused. New CI runs the multi-account browser suite. Screenshots use synthetic data only.

Vercel currently shows shared Production/Preview Supabase and Redis entries. Owner directed preparation of the PR and will configure isolated staging. Feature Preview must stay fail-closed until isolated database migration and server-only HEISENBERG_LOOKUP_SECRET are configured. No main merge or production deployment is authorized for this task. See docs/MULTI_ACCOUNT.md for schema audit, migration, backup/restore, verification, permissions, quota accounting, environment changes, staged rollout, rollback and limitations.
