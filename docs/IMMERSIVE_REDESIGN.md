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

Pending implementation. No phase is accepted based solely on a build.
