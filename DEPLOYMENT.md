# Heisenberg deployment and verification

## Current production: Neon recovery migration (December 10)

Motion update: normal browsers now default to full animation; a reduced-motion system preference defaults to minimal. Explicit saved choices still win. The static sculpture has an Enable animation control that saves full motion for the current account/device. Cursor trails remain opt-in. This is a browser-only change and adds no database traffic.

Production explicitly sets `HEISENBERG_DATABASE_BACKEND=neon`, server-only `DATABASE_URL`, and `HEISENBERG_RATE_LIMIT_BACKEND=postgres`. The Neon project is `summer-night-07590199`, production branch `br-spring-glade-bgkby5kb`, verification branch `br-delicate-night-bgje7d44`, PostgreSQL 17 in Frankfurt. Runtime credentials use a dedicated login with execute-only grants for the app's required protected functions: no direct table access, no administrator privileges and no service_role membership. Original Golden Key hashes and credential-lookup secret are preserved.

The December 7 recovered archive was imported using a direct admin connection, all 17 application tables counted, and workspace JSON compared to the archive. The owner confirmed there were no subsequent local edits. Isolated branch acceptance verified normal chosen-key login, account-isolated goal writes, admin denial and a live free AI reply without modifying the owner's workspace. Expired sessions require fresh sign-in. Stale queued transport work is held rather than replayed; delivery receipts and personal records are preserved.

The existing website address and Telegram bot remain unchanged. The Worker selects Neon with `node scripts/deploy-worker-code.mjs --neon`. Its recovery cron runs every 15 minutes to permit the Free database to sleep between checks; inbound Telegram and normal web wake-ups remain immediate. This replaces the historical one-minute recovery schedule. Free service limits remain real: measure compute, transfer and AI usage. No paid plan was enabled; Argus and Supabase were not deleted. The independently encrypted E: backup and emergency local runtime are retained for recovery, not as an automatically synced source of new changes.

Migration tooling: `postgres-transfer.cjs` imports only allowlisted application COPY data, never SQL from the downloaded archive; an existing target is refused and constraints remain enabled. `configure-neon-runtime.cjs` implements the specifically approved restricted login. `verify-neon-app.cjs` runs synthetic tests only on the verification branch. `prepare-neon-cutover.cjs` preserves workspace digests while holding stale transport work. `activate-neon-web.cjs` uploads only the four required production settings. Administrative and runtime URLs are in ignored `.env.neon*.local` files and must never be committed or exposed to the browser.

## December 10 simplification

### Bandwidth recovery patch

Authenticated web GETs reuse one request-scoped raw workspace snapshot across repository operations, with independent transaction copies and invalidation before any write or CAS retry. Authentication is still verified on every request; no snapshot crosses request/account boundaries. Chat polling backs off from 8 seconds to at most 60 seconds when unchanged, backs off further during errors, stops in hidden tabs and refreshes on return/focus. Follow-up work/quiet windows are checked before loading records. Reviews use the current transaction revision instead of downloading another full document, and unchanged review snapshots are reused for conversation mirroring. Changed/error snapshots are discarded. No follow-up settings, approval authority or personal records are altered.

The website and Worker both need deployment for this patch. `node scripts/deploy-worker-code.mjs` releases the existing Worker without changing database authorization or configuring it against an inaccessible database. Current database restriction still blocks real account acceptance; passing disposable tests is not proof of live recovery. Do not replace current production data with the October backup to bypass the restriction.

The interface defaults to minimal motion and loads WebGL only in explicitly selected full-motion mode. Secondary navigation is behind More features; existing records, deep links and the complete workspace remain available. Previously saved motion choices are preserved.

Run `node scripts/simplify-production.mjs` for preflight or add `--apply` for the authorized production configuration update, then deploy the tested website. This selects the existing free Workers AI gateway for website chat, matching Telegram, without the local Ollama bridge or Gemini fallback in the everyday path. Experimental adapters remain available in source. The script verifies the gateway using synthetic input and prints timing only. It verifies the database limiter before changing the rate-limit backend; a failed preflight preserves the current backend. It never logs credentials or changes personal records.

On December 10 the production Supabase project was INACTIVE. Restore was refused with an organization service-restriction error requiring restrictions to be lifted or a paid upgrade. No paid upgrade was enabled. The production PostgreSQL limiter switch is pending restored database access. Disposable PostgreSQL browser acceptance now exercises the existing limiter migration. Redis resources and credentials must remain until the live switch is verified. Hosting consolidation and normalization of growing conversations are separate migrations, not part of this configuration/UI release.

This is a private, single-owner Next.js application. Release work stays on a feature branch until the owner explicitly approves a production release. Do not reset Supabase or run schema initialization against an existing project without checking its current schema and backup first.

## Runtime configuration

Keep all configuration server-side, without `NEXT_PUBLIC_` prefixes:

- `SUPABASE_URL` and the legacy JWT `SUPABASE_SERVICE_ROLE_KEY`: the existing Supabase project and its server service-role key. The current REST adapter sends the key as both `apikey` and Bearer authorization. Review compatibility before migrating to newer Supabase secret keys.
- `GEMINI_API_KEY`: Google AI Studio key; `GEMINI_MODEL` is optional and defaults to `gemini-3.8-flash`.
- `HEISENBERG_KEY_SALT`, `HEISENBERG_KEY_HASH`, `HEISENBERG_SESSION_SECRET`: generated locally by `scripts/create-golden-key.mjs` from the owner's Golden Key. Never put the Golden Key itself in source or chat.
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`: existing Redis REST connection and read/write token. Login and protected-action step-up fail closed when Redis is missing or unavailable. Counters allow 5 attempts/IP and 30 globally per 15 minutes; verification attempts count against the same budget. Vercel supplies `VERCEL=1`; forwarded client IPs are trusted only there.

Set the appropriate Vercel environment scope. A Preview deployment must use a separate test Supabase project and Redis database for write acceptance tests; do not run synthetic records against the production owner's data. No services or paid plans are provisioned by this repository.

## Verification

Use Node 24 for the test scripts:

```
npm ci
npm test
npm run build
node scripts/auth.integration.cjs
node scripts/browser.integration.cjs
```

On Windows, browser tests use installed Chrome. On CI/Linux, install the bundled browser first with `npx playwright install --with-deps chromium`. HTTP/browser tests override every service credential and use a disposable local Supabase REST mock. They never write to the owner's database.

Optional live checks: `node --env-file=.env.local scripts/check-services.cjs`. This prints status only, reads the owner revision, checks model access and sends Redis PING. Adding `--generate` makes one synthetic Gemini request capped at 16 output tokens; it sends no personal application data.

## Persistence and behavior

The existing owner JSON document and CAS RPC are preserved. Service operations use one snapshot, commit once and retry only confirmed revision conflicts (maximum 3 attempts). Unknown network outcomes are not automatically replayed. AI action receipts, audits and replay ledgers commit atomically. A failed action rolls back to its savepoint. Invalid stored collections fail closed rather than being replaced with empty data. New JSON fields do not require a schema migration, but old application versions will not understand these new features.

Progress is completed weight / applicable weight. Skipped and cancelled tasks are excluded; legacy missing/non-positive weights use unit weight. Empty goals are 0%, never complete. Dashboard progress uses active goals and their combined task weights; pressure is priority-weighted across active goals. A snapshot endpoint prevents different dashboard sections from reading different revisions.

Conversations are stored as protected settings, separately from curated memory. Requests have stable IDs, failed messages remain saved, and retries cannot duplicate a previously committed action batch. Limits: 100 conversations, 300 messages per thread, 8,000 input characters; no silent history deletion. AI receives at most 12 recent messages (2,000 characters each), bounded context and only implemented tools. Daily UTC budgets are 100 chat generations and 10 research attempts, with at most 4,096 output tokens per response. Provider retries and job attempts are bounded; these limits are cost controls, not a billing guarantee.

Research is explicitly manual. The owner reviews the objective and clicks Run public-web research. Jobs have atomic claims, unique leases, a 30-second provider timeout, stale-lease recovery after 2 minutes and at most 3 attempts before a deliberate new run. Failed retry attempts back off. Reports are saved evidence digests with provenance labels and limitations, not independently verified facts. Saved snapshots may be refreshed deliberately.

Daily check-ins are deduplicated in-app when the Notifications view opens. No delivery while the browser is closed is promised. Idea review/warning phases are computed from recorded update dates and are not a background scheduler. Archived/expired records remain intact. Monthly reports use recorded completion timestamps and current progress snapshots; they do not reconstruct unknown historical month-end state.

## Release gates and remaining work

- Verify Preview configuration, live Redis, login, owner step-up and cross-device writes on an isolated test database. Local mocked tests do not prove the live RPC permissions or Redis configuration.
- Confirm existing Supabase backup/PITR coverage and test a restore in an isolated environment before changing production data. This branch does not reset, migrate, back up or restore production.
- Authenticator 2FA and per-session revocation are not implemented. Sessions expire after 30 days; logout clears the browser cookie, and changing the signing secret revokes all sessions. Golden Key step-up is not a second factor.
- Login budget exhaustion can temporarily deny new logins. Edge/WAF abuse protection can improve availability; no paid service is enabled here.
- Destructive deletion, sensitive export and security-policy changes remain unavailable to Professor. Do not add them until stronger authorization/recovery is verified.
- Automatic schedules, closed-browser notifications, configurable idea timing UI, real file uploads, protected conversation deletion, full historical analytics and tested backup restoration remain separate milestones. The manual workflows do not claim these capabilities.
- The JSON state architecture remains suitable only for bounded owner data. Monitor document size and latency; chat/audit growth needs a retention/export or incremental migration design before it becomes large. No history is silently discarded.

Main is not merged and no production release is authorized by a passing build alone. See `ENGINEERING_PROGRESS.md` and `docs/ROUTE_INVENTORY.md` for handoff details.
