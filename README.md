# Heisenberg

A private, account-isolated operating system for goals, execution, accountability, research and persistent conversations with Professor Heisenberg.

The production stack is Next.js on Vercel, PostgreSQL on Neon, and a Cloudflare Worker for Telegram, scheduling and free AI. Authentication and throttling use PostgreSQL. Existing personal records are preserved; tests use isolated fixtures. The original Supabase adapter remains available for recovery compatibility, but production selects Neon explicitly.

- Read `DEPLOYMENT.md` for runtime settings, verification and release gates.
- Read `ENGINEERING_PROGRESS.md` for the current milestone status and next actions.
- Read `docs/ROUTE_INVENTORY.md` for the source and API map.

Run `npm test` and `npm run build` before submitting changes. Production release requires owner approval; work belongs on feature branches.

The multi-account feature requires the versioned migration and a separate staging environment. Read `docs/MULTI_ACCOUNT.md` before configuring Preview or preparing production rollout. Do not run the old owner-only SQL schema as a rollout migration.
