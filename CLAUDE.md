# dashboard

## Purpose

2D ops panel and demo controls for a 3D simulation of an MRT Jakarta station (Bundaran HI first, Dukuh
Atas (interchange) in Phase 2). Shows headway, platform load, facilities, alerts and trains from the `api`
stream, and lets the presenter change time and inject incidents.

Every view and the splash carry the disclaimer in the active language only (decision 142):
"Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan." or
"Concept/demo — not an official MRT Jakarta product; data simulated."

## Stack

- React + Vite, TypeScript strict (the one main framework; ADR 0007).
- Types generated from `../platform/contracts` (private companion repo `platform`, members only)
  with openapi-typescript, committed; CI fails on drift.
- i18n via message catalogs, Bahasa Indonesia default with English toggle (ADR 0009).
- Light and dark theme per `../platform/docs/DESIGN.md` (direction B); tokens, logo and the accessibility
  panel (`src/header/a11y.js`, `src/styles/a11y.css`) come from `pnpm sync:upstream`, never hand-edited.
  Dev port 5173 (ARCHITECTURE port map).
- Go in `simulator` and `api`; Rust in `cms` and `auth`; neither in this repo.

## Commands

```bash
pnpm install          # install pinned deps
pnpm dev              # Vite on :5173, real api on localhost:8080
pnpm dev:mock         # standalone mock mode, no API needed; demo fallback: open /?mockRate=10 (10x, first alert ~1 min)
pnpm build            # tsc -b && vite build
pnpm preview          # serve the build
pnpm lint             # eslint
pnpm typecheck        # tsc -b --noEmit
pnpm test             # vitest (unit + component)
pnpm e2e              # Playwright: mock and live (a11y) projects
LIVE_API=1 DASHBOARD_URL=... API_BASE_URL=... AUTH_URL=... DEMO_BEARER=<access token> pnpm exec playwright test
                      # live acceptance on a throwaway stack (SETUP.md); no address has a default, it refuses without them
pnpm gen:types        # regenerate types from ../platform/contracts
pnpm sync:upstream    # sync upstream fixtures/contracts
bash ../platform/scripts/check-secrets.sh .
```

## Contracts

- REST and WebSocket contracts live in `../platform/contracts`, in the private companion repo
  `platform` (members only; ADR 0010); never hand-edit generated types.
- WebSocket: first message is a `snapshot`, later messages are `delta` with increasing sequence
  numbers; resync from snapshot after disconnect (NFR-04, DASH-12).
- Commands go to the `api` only; the api forwards to the simulator over RabbitMQ (ADR 0004).
- Config via env var names listed in `.env.example` (API base URL, viewer URL, auth URL, mock flag).

Mock / standalone mode: with the mock flag set the dashboard plays the recorded fixture and needs no
API; its controls act on the playback in this browser (DASH-11, ARCHITECTURE standalone modes). The
live build loads the same recording when a visitor asks for it (decision 232) or the address does:
`?replay=<unix seconds>` (README "Views and behaviour"; the viewer reads the same parameter).

Docs (private companion repo `platform`, members only): [PRD](../platform/docs/PRD.md),
[ARCHITECTURE](../platform/docs/ARCHITECTURE.md), [DESIGN](../platform/docs/DESIGN.md),
[ADR 0002](../platform/docs/decisions/0002-server-side-simulation.md),
[ADR 0003](../platform/docs/decisions/0003-repo-split-and-org.md),
[ADR 0006](../platform/docs/decisions/0006-sibling-clone-orchestration.md),
[ADR 0007](../platform/docs/decisions/0007-vite-for-app-repos.md),
[ADR 0009](../platform/docs/decisions/0009-i18n-id-first.md),
[ADR 0010](../platform/docs/decisions/0010-contracts-in-platform.md).

## Rules

- No credentials in any file, prompt, commit or log.
- No internal systems, credentials or non-public data; reference data only from public
  https://www.jakartamrt.co.id, https://bisnis.jakartamrt.co.id (decision 127) or cited public
  sources.
- Disclaimer visible without scrolling on every view, in the active language only (decision 142).
- No hard-coded UI text; all strings from catalogs, ID first.
- Never show severity or status by color alone; controls keyboard-operable.
- Go and Rust never in frontend; one framework only (React + Vite).
- Conventional Commits, one logical change per commit, no co-author lines.
- Changes reach `main` by a pull request (owner, 2026-12-24), which replaces "push to `main`" in older rules: one branch per topic; `gh pr create --assignee @me` with what, why, evidence and before/after; an independent reviewer agent comments and its findings are mended; with green CI a merge commit, then the branch is deleted. Small useful PRs, never a force-push; on conflicts merge `main` into the branch.
- Run `bash ../platform/scripts/check-secrets.sh .` before every commit.
- Public repo. CI publishes the image of green `main` to GHCR; the hosted stack is in `platform/deploy` (ADR 0015).

## Requirements

Owned (PRD `DASH`, `../platform/docs/PRD.md`):

- DASH-01 headway panel: recent departures, current vs scheduled headway
- DASH-02 platform load panel: waiting count and crowd level per track
- DASH-03 facility status panel: out of service first, the rest grouped by type, with search
- DASH-04 alert feed, newest first, cleared alerts marked
- DASH-05 train panel: state, track, load, delay
- DASH-06 time controls: 1x/10x/30x/60x, pause/resume, jump, day type
- DASH-07 incident controls: facility_out_of_service, train_delay, clear
- DASH-08 every control shows API result (ack, reject, timeout)
- DASH-09 header: sim time, day type, speed, connection status
- DASH-10 link to 3D viewer (configurable URL), on the same recording second or live, and back to landing page
- DASH-11 mock mode plays recorded fixture; its controls act on the playback, with a notice
- DASH-12 auto-reconnect and resync from snapshot
- DASH-13 station selector (Phase 2)
- DASH-14 line panel (Phase 3)
- DASH-15 disclaimer visible without scrolling
- DASH-16 splash on first load: the drawn mark, inline SVG with CSS
- DASH-17 live controls need a signed-in person with `sim.control`; a visitor sees how to sign in and
  can play the recording with working controls and the incident preset
- DASH-18 guided tour of six steps, once per browser, again from Bantuan
- DASH-19 public timetable as departures per hour, with its source
- DASH-20 accessibility panel, the same file in five apps (decision 785): choices in the cookie of all apps, on `<html>`
  before the first paint (decision 635; `public/head.js` knows the names of `CHOICES`), and "Bacakan". What the eye reads as a
  sign has words for the ear (`Duration`); a header control stands in `.header-tools`, on a phone once more in `.header-sheet`

Applicable NFRs: NFR-04 mid-run join, NFR-07 incident propagation ≤ 2 s, NFR-09 i18n ID/EN,
NFR-10 disclaimer, NFR-11 splash, NFR-12 data provenance, NFR-13 no credentials,
NFR-14 public, hosted, NFR-15 contract-first, NFR-16 one framework, NFR-17 standalone repo,
NFR-18 quality gates, NFR-20 desktop Chrome ≥ 1280×800, NFR-22 readable status,
NFR-23 no official-product impression.
