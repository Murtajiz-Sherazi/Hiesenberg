# Heisenberg deployment — incomplete security review

1. Create a private Supabase project. Run `supabase/schema.sql` in SQL editor. Enable database backups/PITR as your plan supports.
2. Choose a Golden Key (8–16 digits/symbols, no letters). On your own machine run `node scripts/create-golden-key.mjs 'YOUR_KEY'`. Store the key securely. Never paste it into ChatGPT or GitHub.
3. Set Vercel Production environment variables: `GEMINI_API_KEY`, optional `GEMINI_MODEL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and the three generated authentication values. Also set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from an Upstash Redis database's REST connection settings (use a read/write token). Never prefix secrets with NEXT_PUBLIC_.
4. Deploy Next.js using Vercel; build command `npm run build`. Visit `/login` and enter Golden Key.
5. Before using real data, verify login, rejection of wrong key, persistence across devices, creating/editing goals and tasks, simultaneous changes, logout, and restore from backup.

## Known release blockers
- Login uses atomic Redis counters: 5 attempts per IP and 30 globally per 15-minute window, including successful and malformed attempts. Missing/unavailable Redis fails closed with 503; exceeded limits return 429 and Retry-After. Counters are shared across instances/deployments using the same Redis database. Outside Vercel, forwarded IP headers are not trusted and a shared local bucket is used. Vercel supplies `VERCEL=1` automatically. Verify Redis connectivity before production use; this repository does not provision Redis.
- Attackers can temporarily exhaust the shared owner's login budget. Existing sessions remain usable. Edge/WAF abuse protection is recommended for stronger availability guarantees.
- One-owner design, not multi-account/demo-key ready.
- Database optimistic concurrency rejects conflicting writes rather than silently losing data, but does not auto-retry.
- Chat and R&D reliability, background worker, self-modification, backup restore, and end-to-end acceptance tests are not completed.
- Do NOT consider this archive production-ready until blockers are addressed and a full build/integration test passes.
