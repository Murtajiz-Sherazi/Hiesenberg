# Immersive frontend redesign — audit and acceptance plan

Branch: feature/immersive-3d-rebirth. Base: 766447d. Production main is untouched.

## Reference inspection

On October 20, 2026, inspected APEX Habit, Framer Design and Fabrica marketplace in the browser with screenshots. APEX has oversized, restrained copy paired with a monumental sculpture; Framer uses layered galleries and scale contrast; Fabrica's marketplace artwork demonstrates dramatic type and architectural spacing. No source, proprietary artwork or template code is reused. Full reference interaction behavior was not reverse-engineered.

## Existing workflow inventory

- Login: Golden Key POST, signed session, middleware origin/auth checks. Preserve untouched.
- Dashboard: authoritative progress/pressure from /api/dashboard; all creation/edit/completion forms retain existing endpoints and payloads.
- Goal → milestone → task, reopen, evidence and protected goal controls remain present.
- Professor: conversation navigation/history/search, retry with request ID, action receipts, explicit Golden Key approvals. State is derived from real request/approval lifecycle.
- Research: creation, sources/findings, jobs, completion and saved evidence reports. Reports, notifications/check-in, Reality Check, activity, ideas conversion, knowledge corrections and settings remain accessible.
- Existing browser suite uses isolated synthetic Supabase REST storage; never run writes against the deployed owner's data.
- Existing gaps: calendar uses saved timestamps (reopening clears completion history); historical analytics must only describe current saved records. Backend gaps documented in ENGINEERING_PROGRESS remain outside this redesign.

## Visual plan and implementation stages

1. Foundation: ivory/espresso/burgundy/gold tokens; locally hosted OFL DM Serif Display + DM Sans; native semantic controls; Three.js as the sole 3D runtime.
2. Shell: compact header, chapter navigation, progress rail, keyboard command menu, URL hashes/back/forward, scroll reveals and local-device full/reduced/minimal motion controls.
3. Professor: lazy WebGL orbital sculpture with gold machinery, burgundy core, pointer/drag/keyboard controls, damping, scroll response, real state labels; static SVG fallback, offscreen/hidden pause and resource disposal.
4. Interactions: bounded canvas pointer trail, no native cursor replacement, no effects over editable fields, touch/reduced-motion disabled. Calm focused work.
5. Modules: spatial goal gallery and focused detail; editorial calendar month/week/day/timeline with real deadlines and timestamps; searchable memory and evidence-based pattern exploration; decision comparison and reading-oriented research/chat.
6. Verify: existing security/domain/HTTP/browser tests, targeted deep-link/back/forward, editing, calendar modes, motion persistence, WebGL success/failure, keyboard and mobile tests, screenshots and measured rendering performance. Push milestones and review Vercel preview; no production merge.

## Acceptance evidence

Local acceptance passed for the implemented stages. Final branch/remote status is recorded in the handoff below.

- `npm run build`: PASS (Next 16.3.8, strict TypeScript, production prerender).
- `npm test`: 23 groups PASS, including new calendar deadline/link/timestamp tests and all existing auth, CAS, approvals, progress and AI contract tests.
- Production HTTP integration: 224 private route checks PASS; home requires login; absent Redis remains fail-closed.
- Production Chrome against disposable Supabase mock: PASS. Includes goal creation/edit, milestone/task creation, completion/reopen, authoritative progress after reload, evidence, persisted failed chat/retry, Shift+Enter, report/research/notification workflows, idea conversion and memory correction.
- New browser gates: task deep link after reload, back/forward, searchable chapter menu via Ctrl+K, month/week/day/timeline, calendar task/research links, quick capture save confirmation, memory search and real completion trend exploration.
- Visual/control gates: full/reduced/minimal settings persist, trail toggle persists, cursor overlay has pointer-events:none, keyboard/drag sculpture rotation, pause stops frame production, offscreen scene is disposed, offline state follows the browser, approval controls require a key, mobile overflow absent, WebGL-denied browser retains navigation and static sculpture.
- Timezone gate: production test server runs UTC and browser runs Asia/Dubai. Date-dependent calendar/trend output is mounted on the client to prevent timezone hydration errors. Date-only deadlines retain their calendar date.
- Visual QA: inspected desktop hero, mobile hero/chat, calendar and goal captures. Header/launcher are hidden only in isolated calendar component captures to avoid sticky-overlay artifacts; normal hero captures retain the full UI.
- Performance sample in local Chrome at 1440×1000, DPR 1: 21,396 triangles, approximately 1.3–6.6 ms average renderer submission across local samples; sampled browser rAF cadence approximately 6.95 ms. This measures a small local sample, not GPU completion or a universal FPS promise. Scene DPR is capped, expensive imports are lazy, constrained pixel ratios are reduced, offscreen/hidden work pauses, idle cursor loops stop, and GPU resources are disposed.
- Largest emitted JS chunks are about 383 KB uncompressed. Three.js is loaded separately on scene visibility; no animation framework is installed. Fonts total approximately 317 KB, self-hosted under OFL licenses.

## Boundaries and remaining acceptance

- No API handler, backend service, schema, production row, environment variable or authentication implementation was changed. The existing application/dashboard backend remains the source of progress and pressure.
- Calendar/analytics describe existing saved timestamps. Missing history, cleared completion dates and unrecorded work cannot be reconstructed. Decision-specific pros/cons are not fabricated when the source contains only option strings and overall reasoning/outcomes.
- Calendar is a recorded-event and deadline browser; editing opens the real goal/task/research workspace. No unsupported calendar-write API is introduced.
- Motion/trail preferences are local to this browser/device. They are not silently synced through new backend settings.
- Live Gemini action execution and protected production writes were intentionally not exercised. Existing deterministic action/security tests run against isolated data. Preview service connectivity and production credential/Redis configuration remain as previously configured.
- Desktop and mobile checks use Chrome/Chromium viewport emulation; physical iOS/Android and broad GPU coverage still need owner/device acceptance. A green preview deployment alone is not a live-data workflow test.

## Review handoff

The redesign began from the existing reliability preview code. Remote inspection on October 20 confirmed that the owner had already merged PR #1 into production main (`3de287b`). PR #2 now targets current main and still contains only the frontend/assets/test delta. The agent did not merge or change main. Never merge the redesign without explicit owner approval.


### Software-renderer follow-up

The first Linux browser run passed install, all unit/security tests, production build and HTTP auth checks, then exposed a startup stall while the 3D renderer initialized. The scene now detects software adapters, <=4-core devices and reduced/minimal motion: those paths use direct Phong lighting, simpler geometry and DPR <=1, without generated studio reflections. Capable full-motion hardware retains the original studio materials. A browser test forces a 2-core device and verifies lightweight WebGL plus immediate goal navigation. Remote acceptance is checked again after this change.


### Verified remote handoff

- Functional source checkpoint: `c2c0291d8c7dbcefef61f56601b4607a53f787e5`. GitHub Linux/Node 24 run `39332035760`, job `118332329914`: all install, unit/security, build, HTTP auth and expanded Chromium browser checks SUCCESS. Economy/software scene reports 9,428 triangles. The headless software runner sampled about 87.5 ms rAF cadence versus about 6.95 ms locally; this is why device fallback/quality controls and physical-device acceptance remain important.
- Draft review: https://github.com/Murtajiz-Sherazi/Hiesenberg/pull/2 . Base is current main, not the older unmerged PR. No merge performed.
- Vercel deployment `DuvGtXKffm38FfWoRnPG51GjVEBN`: Ready, Preview, source `c2c0291`, verified directly in the Vercel UI. GitHub combined status did not show this later deployment, so readiness was not inferred from an older status.
- Review URL: https://hiesenberg-git-feature-immersive-3d-30c6f4-murtajizali5477-2328.vercel.app/ . The deployed Golden Key login was inspected read-only. Sign in normally for owner review; production records were not exercised or changed.
- Local captures: `artifacts/spatial-desktop.png`, `spatial-mobile.png`, `spatial-calendar-desktop.png`, `spatial-calendar-mobile.png`, `spatial-goal.png`, `spatial-fallback.png`, and `browser-mobile.png` (conversation). Data in these captures is synthetic.
