# Admin Telegram deployment

The owner authorized production promotion after successfully linking, chatting and creating a test goal through Telegram.

## Scope

Only account `owner` with account type `ADMIN` can link or use Telegram. The database enforces that ADMIN is the owner and permits one ADMIN. The Worker additionally allowlists the verified private Telegram chat and rejects groups. Other accounts have no linking control or access. Future per-account support requires a separate design and authorization.

The live Worker is `heisenberg-omnipresence`; test infrastructure remains separate. Its database is production project `xcwzyqbkpomglhdwxayn`. Only the already verified private-chat identity is promoted into a new live `Telegram · Professor` conversation. Test goals and test messages are not copied. The additive migration preserves existing state and credentials.

The website retains its existing Gemini configuration. Telegram uses the same Professor prompt, memory and action engine with Workers AI's free allocation. No paid fallback is enabled and no hosted Ollama server was purchased. Deletion and other protected actions continue to require approval in the website. Proactive accountability was deployed and enabled with owner approval on 2026-11-09. See `docs/ACCOUNTABILITY.md` for behavior, verification, current settings and rollback.

## Owner controls

Use the owner-only Telegram link in the account banner or `/connect/telegram`. Disconnect there with fresh key verification, or send `/unlink` privately to the bot. Existing account suspension and credential-version changes invalidate cloud access. Sessions on the website are independent of this durable Telegram link.

If relinking, create a private one-use code on the website and use **Copy Telegram linking command**. Send the entire `/start HB_…` command to the bot; plain `/start` displays guidance. Codes expire after ten minutes. Never send a Golden Key to Telegram.

## Operations and limits

Cloud jobs, duplicate suppression, delivery receipts and bounded retries are stored in Supabase. A five-minute cron recovers missed nudges. Network-ambiguous outbound delivery is marked uncertain, not automatically replayed. The UI warns about uncertain/dead deliveries; reviewed retry controls and long-term receipt retention remain follow-up work. Free quotas or a paused database may interrupt service. Attachments and web token streaming are not part of this release.

Production secrets live in ignored `.env.omnipresence.production` and provider secret stores. `scripts/deploy-telegram-production.mjs` uses a production-host assertion and an explicit credential allowlist; it does not change Golden Keys or the web AI provider. The bot webhook must point only to the production Worker. The former test link must be revoked during cutover to avoid duplicate transport.

## Rollback

Disable the production bot webhook and cron first. Revert the feature merge to restore the previous website. Leave additive tables and existing state in place for diagnosis; do not reset the database. Production goals, history and credentials must remain intact. Reconnecting a test webhook is an explicit operator action and must not copy live data to test storage. Argus resources remain untouched.
