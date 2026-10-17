# Heisenberg deployment — incomplete security review

1. Create a private Supabase project. Run `supabase/schema.sql` in SQL editor. Enable database backups/PITR as your plan supports.
2. Choose a Golden Key (8–16 digits/symbols, no letters). On your own machine run `node scripts/create-golden-key.mjs 'YOUR_KEY'`. Store the key securely. Never paste it into ChatGPT or GitHub.
3. Copy values from `.env.example` into your Vercel project environment variables. Set `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and the three generated authentication values. Never prefix secrets with NEXT_PUBLIC_.
4. Deploy Next.js using Vercel; build command `npm run build`. Visit `/login` and enter Golden Key.
5. Before using real data, verify login, rejection of wrong key, persistence across devices, creating/editing goals and tasks, simultaneous changes, logout, and restore from backup.

## Known release blockers
- Login endpoint has no distributed rate limiting; add before public exposure.
- One-owner design, not multi-account/demo-key ready.
- Database optimistic concurrency rejects conflicting writes rather than silently losing data, but does not auto-retry.
- Chat and R&D reliability, background worker, self-modification, backup restore, and end-to-end acceptance tests are not completed.
- Do NOT consider this archive production-ready until blockers are addressed and a full build/integration test passes.
