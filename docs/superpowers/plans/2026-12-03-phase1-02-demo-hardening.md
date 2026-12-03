# Dashboard M1.8 demo hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, chosen by the
> M1.8 prompt) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> Concept/demo — not an official MRT Jakarta product; data simulated.

**Goal:** Close dashboard items D1–D5 of M1.8 (PRD M1.8, PROGRESS "Next", dashboard).

**Architecture:** D1 ports viewer 3128e28's schedule-based replay into
`src/source/fixtureSource.ts`. D2 adds a ~720 px e2e spec and the CSS needed to pass it (narrow
layout via media query, no component fork). D3–D5 are verification runs against the compose stack
and the e2e suite, recorded in an acceptance file.

**Tech Stack:** React 19 + Vite 8, TypeScript 5.9 strict, Vitest 5, Playwright 1.65.

**Spec:** `../platform/prompts/02-demo-hardening.md` (dashboard D1–D5), `../platform/docs/PRD.md`
(NFR-10, NFR-20 with the ~720 px exception, DASH-15, DASH-16), `../platform/docs/DESIGN.md`.

## Global Constraints

- Disclaimer verbatim: "Concept/demo — not an official MRT Jakarta product; data simulated." plus
  "Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan." in ID mode, visible without
  scrolling, also at ~720 px (NFR-10, NFR-20, decisions 26, 32).
- No new features, no contract changes, no hard-coded UI text, status never by color alone.
- Never run pnpm with `CI` set in this checkout; CI rehearsal only in a scratchpad clone with its
  own `--store-dir`.
- Writes only in this repo or the session scratchpad. Never commit in `../platform`.
- `bash ../platform/scripts/check-secrets.sh .` exits 0 before each commit; push after each commit.

## Review Focus

- Long stall (hidden tab, laptop sleep) in mock mode: replay must resume at the rate, not burst
  through minutes of fixture — test `resumes at the rate after a long stall` (Task 1).
- Very high `?mockRate` with late timers: one timer applies at most 200 messages — covered by the
  `MAX_BATCH` cap; the rate tests in Task 1 keep the normal path.
- Paused-state header at 720 px (extra "Dijeda" label) in ID, the longest language: Task 2 checks
  the header has no horizontal overflow in ID.
- Controls panel at 720 px: every control reachable (in view or by scrolling its panel) and
  clickable — Task 2 scrolls each control into view and checks it is not covered.
- Splash at 720 px: disclaimer visible over the splash — Task 2 includes the splash case.

---

### Task 1: D1 — mock replay keeps its rate when timers fire late

**Files:**
- Modify: `src/source/fixtureSource.ts`
- Test: `src/source/fixtureSource.test.ts`

**Interfaces:** `createFixtureSource({ load, store, rate }): DataSource` unchanged.

- [ ] **Step 1: Write the failing tests** — port the two viewer tests verbatim:
  `keeps the rate when a timer fires late` (rate 10, 8 lines, `performance.now` stalled +450 ms →
  after 100 ms seq 6, after 50 ms more seq 7) and `resumes at the rate after a long stall instead
  of replaying it` (stall 60 000 ms → seq 2 after 100 ms, seq 3 after 100 ms more).
- [ ] **Step 2: Run** `pnpm exec vitest run src/source/fixtureSource.test.ts` — expected: the new
  "keeps the rate" test FAILS (old code is a chain of delays).
- [ ] **Step 3: Implement** a schedule: `due` starts at `performance.now()`; each step resets `due`
  to now when lag > `MAX_LAG_MS = 2000`, applies messages while `due < now` up to
  `MAX_BATCH = 200`, then `setTimeout(step, max(0, due - performance.now()))`.
- [ ] **Step 4: Run** the file again — all tests PASS; then `pnpm test`.
- [ ] **Step 5: Commit** `fix(dashboard): keep mock replay on rate when timers fire late`.

### Task 2: D2 — ~720 px window

**Files:**
- Create: `e2e/narrow.spec.ts`
- Modify: `src/styles/app.css` (media query `(max-width: 900px)`), components only if CSS cannot
  do it.

- [ ] **Step 1: Write the failing spec** at 720×800, ID and EN, mock project:
  - disclaimer (EN; plus ID in ID mode) `toBeInViewport({ ratio: 1 })`, document does not scroll;
  - header `scrollWidth <= clientWidth`; viewer link, home link, language radios in viewport;
  - for every enabled-or-disabled control in the controls panel (`[data-area=controls]`
    buttons, radios, inputs, selects): `scrollIntoViewIfNeeded()`, then `toBeInViewport()` and the
    element at its centre is the control itself (not covered);
  - splash at 720×800: disclaimer visible over the splash.
- [ ] **Step 2: Run** `pnpm exec playwright test e2e/narrow.spec.ts --project mock` — record which
  assertions fail.
- [ ] **Step 3: Fix CSS** for the failures only: narrow header (wrap/compact status), grid reflow
  so panels keep a usable width; keep ≥ 1280 layout unchanged.
- [ ] **Step 4: Run** narrow spec and `disclaimer.spec.ts` (1280/1440 unchanged) — PASS. Screenshot
  at 720×800 into `test-results/` and look at it.
- [ ] **Step 5: Commit** `fix(dashboard): fit header and controls in a 720 px window`.

### Task 3: D5 — splash 3.5 s flake without retries

- [ ] Run `pnpm e2e --retries=0 --repeat-each=5` for `splash.spec.ts` (and the full suite once
  cold with 4 workers, `--retries=0`). Report counts. Fix only if the cause is in the dashboard
  (e.g. splash timer starts late); a load-only timing miss is reported, not "fixed" by loosening.

### Task 4: D3 + D4 — live acceptance and splash against the Docker image

- [ ] `cd ../platform && docker compose --profile simulator --profile api --profile dashboard up -d --build --wait`, `make demo-reset`.
- [ ] D3: `LIVE_API=1 pnpm exec playwright test --project live-api` — 7/7 expected; record NFR-07 trial times.
- [ ] D4: splash against the image on :5173: run `splash.spec.ts` against `baseURL=http://localhost:5173`
  with no webServer (Playwright config gets an env-gated `docker` project if needed) — plays via
  local wasm (200), skippable, ends ≤ 3.5 s; `curl -sI .../assets/*.wasm` shows `application/wasm`.
- [ ] Reset the stack (`make demo-reset`) and leave it as found.

### Task 5: Gate, acceptance record, handoff

- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`, `pnpm gen:types && git diff --exit-code`,
  `pnpm sync:upstream --check`, check-secrets.
- [ ] Write `docs/acceptance/2026-12-03-m1.8.md` with real output for D1–D5.
- [ ] Commit `docs: record M1.8 dashboard acceptance`, push, CI green on pushed HEAD (`gh run watch`).
- [ ] Print the PROGRESS handoff block for the owner.

### Task 6: D6 — splash ends within 3 s (decision 34, NFR-11)

- [x] Unit test first: `src/splash/Splash.test.tsx` "calls onDone once by the … ms hard cap" at the
  new cap (2900 ms, then 2700 ms after measurement); run, see it fail against 3000; set `SPLASH_HARD_CAP_MS` in
  `src/splash/markers.ts`; green.
- [x] `e2e/splash.spec.ts`: an init script records `performance.now()` when `.splash` leaves the
  DOM (MutationObserver); assert ≤ 3000 ms from navigation start, no wall clock.
- [x] `--retries=0`: 3 full runs; `splash.spec.ts --repeat-each=10 --workers=4` (40 timing runs);
  5/5 against the compose `dashboard` image. Lower the cap if the in-page time needs it.
- [x] Gate, acceptance note, commit, push, CI green; print the PROGRESS block.
