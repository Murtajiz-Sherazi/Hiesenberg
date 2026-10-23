# AI service recovery — October 23, 2026

The production chat endpoint returned HTTP 503. Independent generation requests containing only synthetic text confirmed Gemini 3.8 Flash and 3.7 Flash returned 503 UNAVAILABLE, while 3.5 Flash returned readable output with the same API key. Model catalogue availability alone did not establish generation availability. No saved chat history was included in these probes.

Production GEMINI_MODEL was changed to gemini-3.5-flash and the existing production code was redeployed. The existing hiesenberg-ashy.vercel.app alias was explicitly assigned to that Ready deployment. The owner confirmed that Professor replies again. Neither database state nor Golden Keys were modified.

The code hotfix defaults to that verified model, permits a configurable GEMINI_FALLBACK_MODEL (default gemini-3.5-flash), and caps all provider attempts, including fallback, at three. Temporary server/network failures and a missing model can use fallback before action parsing or execution. Quota responses retry the same model; authentication and other permanent request errors are not retried. Existing action idempotency and deletion approvals remain unchanged.

Provider errors now have safe, provider-specific API responses, without exposing raw provider payloads or credentials. Storage errors retain their existing non-destructive failure response. The 8,000-character message limit, bounded recent conversation context and all saved chats remain unchanged.

An isolated hotfix checkout from main excludes the unreleased multi-account migration. Its clean dependency install identified critical Next.js advisories; Next.js was updated from 16.3.8 to 16.4.3, and npm audit then reported zero vulnerabilities.

Verification includes provider fallback/retry/quota/error-mapping tests, existing conversation persistence/action/approval regressions, production build and private-route authorization checks. A real Professor pipeline test with empty synthetic context returned CONNECTION_OK with zero application actions. Never copy production workspace content or credentials into diagnostics.
