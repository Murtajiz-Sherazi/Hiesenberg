# Multi-account implementation and release gate

## Existing architecture audit

The existing database is **one** `public.heisenberg_state` row (`account_id = owner`), with optimistic revision compare-and-swap. Every personal collection, chat, memory, report, queue, approval, receipt and preference is inside this JSON document. There are no implemented file uploads or Supabase Storage buckets in this repository: evidence is text/link metadata, not an attachment storage service. The old CAS procedure hardcodes owner. Authentication verifies an environment scrypt hash and signs a stateless owner cookie. Step-up verifies the same environment key. Research is manually invoked in the authenticated HTTP request; no cron scheduler exists. All private API routes must enter trusted account context, including future routes (coverage test).

## Implementation approach

Preserve the owner's existing state row and JSON byte-equivalent content; normalize accounts, credentials, revocable sessions, monthly usage, administrative confirmations and audits into separate tables. Keep existing aggregate documents as tenant-owned rows rather than rewrite thousands of domain operations. SQL session-scoped read/CAS procedures derive the tenant from a validated session, never a request account ID. RLS denies browser access; service-role RPCs also verify session proof and role. No global tenant cache or mutable singleton identity.

Golden Keys use random salts and asynchronous scrypt. A separate server-only keyed lookup digest supports indexed lookup. The existing environment verifier remains an ADMIN-only login fallback, without needing the owner's plaintext key. Old stateless cookies require re-login. New sessions use random opaque tokens stored only as digests, checked against current account status/version on every protected request and database operation.

## Production boundary

The owner has requested deployment and authorized isolated staging setup. Production rollout remains gated by the checks below. Production owner records must not be reset. Before rollout, take an encrypted database backup, rehearse restoration in an isolated staging project, apply the versioned migration twice to staging, compare owner revision/data digests, run database and browser isolation tests, configure server-only secrets in staging, and validate the existing key privately. Do not point a feature preview at production storage.

Supabase's service role bypasses RLS; the new procedures must not rely on RLS alone. Reference: https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/database/functions.


## Environment configuration

| Variable | Handling |
| --- | --- |
| SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY | Existing server-only pair. Preview must use a separate staging project; Production retains its own project. Never expose the service role in client code. |
| HEISENBERG_KEY_SALT / HEISENBERG_KEY_HASH | Keep the existing owner's values unchanged. They remain the ADMIN-only legacy scrypt verifier. Never ask the owner for plaintext. |
| HEISENBERG_LOOKUP_SECRET | NEW server-only random secret of at least 32 characters, distinct for staging and production. Stable keyed credential lookup pepper. Back it up securely; replacing it invalidates indexed user-key lookup and requires a planned credential re-registration. No NEXT_PUBLIC prefix. |
| UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN | Existing server-only pair. Use isolated staging Redis; counters are per IP and credential/account dimension. Fail closed on outage. |
| HEISENBERG_RATE_LIMIT_BACKEND | Defaults to redis, preserving production configuration. Set postgres for the isolated feature Preview to use its own Supabase database, without paid Redis. Apply 20261020114924_postgres_rate_limit.sql first. Upstash variables are unused in postgres mode; unavailable/invalid database responses fail closed without fallback. |
| GEMINI_API_KEY / GEMINI_MODEL | Existing server-only provider settings. Demo makes no provider calls. Use staging billing limits for staging smoke tests. |
| HEISENBERG_SESSION_SECRET | Retained in environment for a possible old-code rollback; new opaque sessions do not use it. Do not delete or change it during this rollout. |

No runtime development bypass or alternate master key is introduced. The administrator manually selects USER and DEMO keys in the control center; no demo key is committed. New keys need 20–128 varied characters; common/repetitive patterns, duplicate indexed keys and the legacy admin key are refused. This is local strength screening, not a claim to query a comprehensive breach database. Keep browser/password-manager handling private.

## Staging and production rollout

1. Freeze owner writes for the verification window. Take a full encrypted PostgreSQL backup including roles/schema/data, plus a separately protected environment backup. Use Supabase's supported backup/restore tools or pg_dump with an operator-supplied connection; never pass database passwords on a command line or commit backups. Verify restoration into an isolated project before applying anything to production.
2. Inventory the remote catalogue (including Storage buckets, policies and business tables) using the database owner. This repository implements only the aggregate state table and metadata links, not an upload/storage service. Any additional remote personal-data tables or buckets require explicit ownership mapping before rollout. Do not assume an unaudited remote bucket is safe.
3. Apply supabase/migrations/20261020_accounts.sql to the **staging restore**. It aborts if owner is missing or existing state rows have ambiguous ownership. It stores the pre-migration owner revision and SHA-256 content digest without copying personal records into logs. Reapply the migration to verify idempotence.
4. Run supabase/verify_accounts.sql during the maintenance window: owner_content_unchanged=true, orphan_workspaces=0, one ADMIN, RLS enabled, no anon/authenticated procedure execution. Compare the original owner revision/digest independently to the restored backup. Unknown legacy JSON fields are retained, not silently dropped.
5. Add branch-specific Preview overrides for the isolated Supabase, Redis and lookup secret. Keep the existing owner salt/hash only in its trusted production environment; use a synthetic staging owner key/hash for staging unless the owner privately chooses to verify the legacy production key there. Never give real keys to the coding agent.
6. Deploy/redeploy the feature Preview; the build does not migrate or seed any remote database. Sign in with the staging owner key, create Uncle and the one DEMO with manually chosen strong keys, then perform the acceptance scenario across separate browser profiles. The demo is created from source-authored fiction, never copied from the admin account.
7. Only after staged acceptance and explicit owner approval: migrate production under the maintenance window, confirm owner digest/revision preservation, configure its new lookup secret, deploy the reviewed code, and have the owner privately verify their existing key. Existing stateless owner cookies are intentionally invalidated; sign in again. Create the shared demo and users from Admin Control Center.
8. Monitor account service failures, Redis availability, quota refusals and isolated account usage. Never log request bodies, cookies, credentials or provider prompts. Keep production and staging secrets separate.

### Current external gate (October 20, 2026)

Created the isolated Heisenberg Staging project (poufgjucbzovjtonqtxm) in the owner's selected organization. Only its synthetic legacy baseline was initialized; production data was not copied. Applied the account migration twice: one ADMIN, zero orphan workspaces, all RLS enabled, synthetic owner revision/content unchanged, no anon/authenticated procedure access. The PostgreSQL limiter migration is installed and its service-role smoke test confirms throttling. It uses atomic row locks, fixed windows, bounded expiry cleanup and hashed dimensions. Upstash's one-free-database limit led the owner to select this alternative. Vercel's codex/multi-account-golden-keys Preview branch has HEISENBERG_RATE_LIMIT_BACKEND=postgres; Production has no override and retains Redis.

Remaining: branch-specific staging SUPABASE_URL/service-role credentials, separate lookup secret and synthetic staging owner verifier, hosted account acceptance, and the encrypted production backup/restore rehearsal. Existing Supabase values still target production until those overrides are configured; do not redeploy or authenticate the feature preview against them. No production migration, reset, main merge or deployment has been performed. Local verification after the limiter change: 28 test groups, production build and 232 private API checks passed.

## Security and behavior details

- Account records, credentials, sessions, monthly usage, administrative confirmations and audit records are normalized tables. Each workspace remains one account-owned JSON aggregate for compatibility, including all chats/reports/jobs/settings. The database infers ownership from session proof for reads and CAS writes. Service-role direct table access and the old hardcoded owner mutator are revoked. No browser RLS policies grant data access.
- USER/DEMO cannot call admin procedures. Only one ADMIN and one DEMO are permitted by database uniqueness constraints. The sole admin cannot be suspended, revoked, rotated or reset through account-management operations; updating its allowances is permitted with fresh verification and requires re-login afterward.
- Admin prepare and execute both require fresh Golden Key verification, same-origin checks, Redis throttling and the same server-side session. Confirmation expiry is 10 minutes; exact target ID is required for existing accounts. A reset binds the state revision; changed state refuses execution. Every committed management action records metadata only. Confirmation consumption, reset and audit commit in one transaction.
- USER writes and AI tools are separately permission-checked. Calendar date editing, nested goal memory, personal AI actions and research execution are covered. Unknown route mutations cannot bypass session/tenant checks. Personal data is never retrieved by the admin directory; it contains labels/status/last-login/usage/storage bytes and administrative event metadata only.
- Rotation/revocation/status/permission changes increment credential versions and revoke existing sessions immediately. Shared demo credentials do not expire; browser sessions expire independently after 30 days. Transient demo chat state exists only in each browser. Reset Demo restores the canonical fictional document and revokes demo sessions, without touching other rows.
- Monthly chat/research request and estimated-token reservations are enforced atomically in SQL before provider work, using UTC YYYY-MM. Chat reserves 405,504 token budget units (three attempts bounded to 128 KiB requests plus 4,096 output tokens each); research reserves 65,536 units. These are conservative reservations, not actual provider billing or measured token counts. Failed/network-ambiguous calls are not automatically refunded. Storage bytes and job-record capacity are enforced at CAS commit. The configured limits can bind independently.
- Research jobs store account ownership; legacy jobs without an account field are accepted only in the migrated owner document. Workers execute inside request-scoped tenant context; no unauthenticated scheduler/global worker was added. Approval IDs, conversation IDs and action idempotency keys are scoped by the same workspace row.
- The admin can revoke access and reset users. Permanent account deletion and administrator impersonation are intentionally not implemented. There is no 2FA claim: fresh Golden Key verification is step-up authentication with the same factor.

## Rollback and recovery

Preserve all new tables and per-account state rows. A code rollback does **not** reverse destructive resets, restore content, or undo credential rotation. Restore lost content only from the separately verified encrypted backup under an approved account-scoped recovery plan.

For an emergency return to the previous owner-only release: stop new-account traffic, record the maintenance event, take a fresh backup, switch routing/code back to the reviewed owner-only revision, and have the DB operator execute supabase/rollback_accounts_access.sql. This revokes v2 sessions and restores the old service-role owner-access privileges, without deleting any new account rows. USER/DEMO keys will not work in the old release. Existing admin environment hashes/session secret must remain unchanged. Return forward only after rechecking privileges, session invalidation and account isolation. There is no destructive down migration.

## Executable local verification

- npm test: legacy/domain regressions, real PostgreSQL migration twice, owner digest preservation, Admin/User A/User B/DEMO separation, cross-account object/context/conversation access refusal, RLS/RPC privileges, quotas, stale/expired/replayed admin confirmations, rotation/revocation/suspension, weak/duplicate keys, scoped resets and no repository owner fallback.
- npm run build: full production build and TypeScript checks.
- node scripts/auth.integration.cjs: every private endpoint rejects missing/forged sessions; unconfigured limiter fails closed.
- node scripts/browser.integration.cjs: existing production desktop/mobile UI, 3D, clock, calendar, task, evidence, chat persistence, approvals and navigation regressions with synthetic state.
- node scripts/accounts.browser.cjs: real embedded PostgreSQL behind the production HTTP handlers, trusted local HTTPS Redis mock (TLS verification stays enabled), admin chosen-key UI provisioning, separate user workspaces, two independent demo browsers, all demo mutation paths denied, CSRF refusal, suspension/rotation/reactivation, scoped resets and no owner data loss.

Artifacts under ignored artifacts/: accounts-admin-desktop.png, accounts-demo-desktop.png, accounts-demo-mobile.png. All browser records/credentials are synthetic; no production context is sent to Gemini by these tests. PGlite exercises actual PostgreSQL procedures/constraints locally, but hosted Supabase/PostgREST permissions and the owner acceptance scenario must still be rehearsed on the isolated staging project before production approval.

Authentication security metadata (login outcome, step-up outcome, account ID when known, timestamp) is stored separately from personal state. No keys, IP addresses or credential material are included. Administrative audit entries retain committed management operations. Security-event retention is 30 days, pruned during authentication maintenance; account resets do not reset monthly usage counters or erase administrative/security audit records. IP trust on Vercel follows its overwritten X-Forwarded-For contract: https://vercel.com/docs/headers/request-headers. Local deployments deliberately share a fallback IP bucket unless deployed behind a separately reviewed trusted proxy.

Final local results: 27 test groups passed; 232 private API HTTP checks passed; the existing desktop/mobile suite passed; the new PostgreSQL-backed account browser acceptance passed, including 57 demo mutation endpoints returning 403/405 without state changes. No hosted staging acceptance is claimed.
