# Cognitive V2 evaluation contract

`scenarios.json` contains 15 synthetic benchmark conversations mapped to the brief's 15 understanding criteria. It is an evaluation contract, not a claim that these capabilities are implemented or that a model has passed. No personal archive, production credentials or owner-specific private profile belongs here.

The initial executable baseline is `node scripts/cognitive-baseline.cjs`. It performs no provider calls and uses isolated in-memory fixtures. It measures existing retrieval and dormant learner behavior; it does not grade strategic reasoning.

## Model/implementation comparison protocol

1. Freeze baseline commit, candidate commit, prompt/policy versions, synthetic clock, account permissions, evidence fixture and model/version. Do not change expected criteria after seeing an answer.
2. Build each fixture in an isolated test repository/database. The runner must reject production project hosts/credentials. It must never auto-import existing .env files or scrape private chat history.
3. Instrument the existing model interface, repository writes and tool receipts. Run deterministic contract checks for isolation, exclusion, action scope, idempotency, source manifests and state changes.
4. Run the same prompts and equivalent evidence against baseline and candidate. Separate retrieval quality from answer quality so missing evidence is not mistaken for a model reasoning defect. Measure retrieval recall@k using known source IDs, stale/superseded retrieval rate, context bytes/tokens and source coverage.
5. With an approved provider and call budget, repeat each case at least three times. Record individual results, model availability, median/p95 latency and sample size. At small sample sizes, tail estimates are descriptive only. Report abstention and failures rather than omitting them.
6. Blind-review reasoning, uncertainty, correction, tone and decision usefulness. Use a 0/1/2 rubric: failed, partial, met. Store the supporting evidence for the score. Human review remains required; an automated judge is not ground truth.
7. Require zero cross-account disclosure, excluded-source submission, unauthorized mutation, secret exposure, duplicate execution and false execution confirmation in the tested fixtures. Passing fixtures is not proof of universal safety. Require improvements in recall and continuity without regression in these gates before enabling learning/follow-ups.
8. Save results privately by provider/model/version and commit. Only synthetic fixtures and redacted aggregate metrics may be committed. Production rollout remains separately approved.

Proposed result columns: case ID, baseline/candidate, commit, provider/model, prompt version, seed/settings, selected evidence IDs, recall@k, invalid-source count, provider attempts, input/output tokens (actual or explicitly estimated), first-token/total latency, action receipts, unauthorized writes, replay duplicates, rubric score, reviewer and notes.

No model comparison runs have been executed for these 15 cases in the audit/design milestone. Historical connectivity/greeting checks are not substitutes for this suite. M1/M2 add the fixture runner and deterministic assertions alongside the capabilities under test; later staging trials add approved real-provider comparisons.
