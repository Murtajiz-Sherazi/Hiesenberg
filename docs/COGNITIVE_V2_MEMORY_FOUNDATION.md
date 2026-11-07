# M1: memory metadata, corrections and exclusions

Implemented on `codex/cognitive-engine-v2`; not merged or deployed to production. Automatic learning, personal archive import, semantic retrieval and proactive conversations remain disabled/unimplemented in this milestone. No database migration, production data rewrite or paid service is needed for these additive JSON fields.

## Behavior

- New memories receive server-generated source kind/date, a revision, one of six memory kinds and explicit certainty metadata. A user statement is not labeled independently verified evidence. Explicit chat retention links to the authenticated conversation and message; manual entry/correction is labeled manual. Existing records without metadata remain readable with unknown provenance.
- Corrections keep the same memory ID and append the prior value, certainty, revision, source references and supersession date to reviewable history. Only the current version enters model context. Stale UI edits fail with 409 rather than overwriting a newer correction. API PATCH now requires `expectedRevision` (legacy records start at 1).
- Exact duplicate retention returns the existing record without increasing confidence. A conflicting subject or superseded title requires correction of the existing record. The dormant learner no longer reinforces contradictory content or boosts confidence from repeated extraction.
- Never Learn hides a memory from context and read tools and stores account-private exclusion fingerprints/source references. Approved deletion also records exclusions atomically, including deleted descendants. Forgotten values are not copied into the exclusion index; it contains fingerprints and provenance references only.
- Known excluded or superseded conversation messages and their assistant replies are removed from future model history. A retry of an excluded source is rejected before provider submission. Context and privacy controls are assembled from one repository snapshot.
- The memory editor exposes kind, certainty, exclusion, revision, source information and prior versions. Restoring an existing excluded record requires an explicit authenticated manual control; it cannot clear another deleted record's exclusion. Protected permanent deletion still uses existing approvals.
- Automatic extraction requires an explicit reviewed-source flag at its internal interface and has no live call site. The inactive learner ignores non-explicit candidates. Ordinary conversation still cannot authorize goals, tasks, Inbox entries or memory writes.

## Privacy boundaries and limitations

Exclusion matching covers canonical title/scope and normalized exact content fingerprints, plus known message references. It is not semantic detection of every paraphrase. Legacy memories with unknown sources cannot reliably identify their original chat messages; the UI explains that excluding a memory does not erase original chats. Those chats remain owner-visible. This is not a guarantee of universal semantic forgetting or retroactive erasure from past provider calls.

Source histories are retained only for the owner's correction review and omitted from model context/read-tool memory payloads. A memory's certainty is not a calibrated probability. Legacy numerical confidence is not upgraded by this milestone. The current title-based canonical subject is conservative; broader entity/fact normalization belongs to M2.

No new conversation summarizer or semantic index exists yet. The frozen synthetic retrieval case still misses a synonym-related memory; the candidate report states this rather than claiming retrieval improved. Raw private data, actual personal facts from the brief, and production credentials are not used in the evaluation fixtures.

## Verification

- 62 automated tests passed, including seven new memory-foundation tests: provenance/correction history, prompt filtering, duplicate/conflict handling, Never Learn/restore, approved-deletion exclusions, excluded-source replay, disabled learning, malformed-control fail-closed behavior, stale API edits and two-account isolation.
- `npm run build` passed.
- Disposable synthetic browser regression passed, including memory kind/certainty edits, revision history and Never Learn/restore controls. No production storage or credentials were used by browser tests.
- `node scripts/cognitive-baseline.cjs` compared with the frozen audit baseline: blocked memory recreation changes from true to false; contradictory same-title learning changes from reinforce to ignore; confidence stays 0.7 rather than increasing to 0.82. The explicit correction API/UI is independently tested to save the new value and preserve prior evidence.
- Candidate measurements: `evals/cognitive-v2/memory-foundation-observations.json`. These are deterministic application-policy observations, not a model intelligence benchmark.

## Release and rollback

Keep PR #11 draft until reviewed. Production merge, website deployment and rebuilding the Telegram Worker require explicit owner approval. Both transports must receive the same shared memory code. No production backfill should be run: legacy metadata is added lazily on an authorized write, with unknown source retained honestly.

Before production promotion, pass CI authentication/browser/account checks and review the API revision requirement. Do not import personal facts or enable learning/follow-ups as part of generic deployment. After new metadata/exclusions exist, a rollback must retain compatible privacy readers: reverting to an older serializer that dumps full memory objects could expose historical values. Prefer disabling the new editor/rolling forward while retaining projection and exclusion enforcement. Do not drop exclusion settings, flatten history, reset account state or change Golden Keys to roll back.
