# Telegram staging connection

Branch: `codex/omnipresence-v1-1`. Production is unchanged; this is not the completed V1.1 release.

## Owner linking

1. Sign into the feature Preview with the staging-only Golden Key.
2. Open `/connect/telegram`, choose one conversation, and verify the key there.
3. Open the generated private Telegram link and press Start within ten minutes.
4. The bot confirms the link. Send a simple greeting, then open the same conversation on the web to check synchronization.

Never send a Golden Key to Telegram. Only its one-use linking code is sent. Linking enables new web messages and Professor replies in that conversation to be transmitted to Telegram. Existing history is not bulk exported. Telegram messages use the same Professor prompt, account context, memory and action engine. Protected actions still require web approval. The initial staging allowlist permits only the privately verified owner Telegram chat.

## Infrastructure and cost

- Dedicated `heisenberg-omnipresence-staging` Cloudflare Worker; Argus is untouched.
- Isolated Supabase project `poufgjucbzovjtonqtxm`, with additive transport migration, RLS and service-only RPCs.
- Vercel Preview overrides apply only to this feature branch. Production environment variables are unchanged.
- Cloudflare Workers Free verified in the account dashboard. Workers AI uses the free allocation; there is no paid fallback. Current model is `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, not Ollama. No free hosted Ollama server was found or purchased.
- Small synthetic inference check succeeded in approximately 710 ms. This is not an end-to-end conversation latency guarantee or a quality benchmark.
- Jobs and outbound deliveries are durable in Supabase; a five-minute Cloudflare cron recovers missed wakeups. Free Supabase may pause; free services do not provide an always-on SLA. Workers Free CPU limits still require real conversation acceptance testing.

## Recovery and limitations

Inbound updates and action execution are deduplicated. A network-ambiguous Telegram send is marked uncertain rather than blindly repeated. Failed processing retries with bounded backoff and eventually dead-letters. The linking screen exposes delivery warnings; an owner-reviewed retry UI remains pending. Delivery receipts are retained to prevent replay of old messages. A separate retention scheme for those receipts is still needed at larger scale.

Accountability evaluation remains disabled. Provider streaming is not yet streamed into the web UI. Attachments are not accepted through Telegram. These are outside this connection milestone and must not be represented as completed.

## Disconnect and rollback

Use Disconnect in the authenticated linking screen or send `/unlink` privately to the bot. Revocation invalidates cloud access and blocks further outbound delivery. For full transport rollback, remove this bot's webhook and remove the dedicated staging Worker's cron/deployment; leave Argus untouched. Keep additive tables while diagnosing; do not reset the database. Revert the feature commit in staging if needed; no production rollback is required because production was not changed.

Secrets stay in ignored local files and provider secret stores. `scripts/deploy-telegram-staging.mjs` and `scripts/upload-telegram-preview.mjs` enforce the isolated staging database and explicit credential allowlists. Neither script enables production.
