# dashboard

## Purpose

2D ops panel and demo controls for the MRT Jakarta 3D station simulation (Bundaran HI first, Dukuh
Atas BNI in Phase 2). Shows headway, platform load, facilities, alerts and trains from the `api`
stream, and lets the presenter change time and inject incidents.

Every view carries: "Concept/demo — not an official MRT Jakarta product; data simulated."

## Stack

- React + Vite, TypeScript strict (the one main framework; ADR 0007).
- Types generated from `../platform/contracts` with openapi-typescript, committed; CI fails on drift.
- i18n via message catalogs, Bahasa Indonesia default with English toggle (ADR 0009).
- Dark theme per `../platform/docs/DESIGN.md`. Dev port 5173 (ARCHITECTURE port map).
- No Go in this repo.

## Commands

All planned — Phase 1 (no product code yet):

```bash
npm install          # planned — Phase 1
npm run dev          # planned — Phase 1: Vite on :5173
npm run dev:mock     # planned — Phase 1: standalone mock mode, no API needed
npm run build        # planned — Phase 1
npm run lint         # planned — Phase 1
npm test             # planned — Phase 1
npm run gen:types    # planned — Phase 1: regenerate types from ../platform/contracts
bash ../platform/scripts/check-secrets.sh .   # works today
```

## Contracts

- REST and WebSocket contracts live in `../platform/contracts` (ADR 0010); never hand-edit
  generated types.
- WebSocket: first message is a `snapshot`, later messages are `delta` with increasing sequence
  numbers; resync from snapshot after disconnect (NFR-04, DASH-12).
- Commands go to the `api` only; the api forwards to the simulator over RabbitMQ (ADR 0004).
- Config via env var names listed in `.env.example` (API base URL, viewer URL, mock flag).

Mock / standalone mode: with the mock flag set the dashboard plays a recorded fixture, needs no
API, and disables controls with a notice (DASH-11, ARCHITECTURE standalone modes).

Docs: [PRD](../platform/docs/PRD.md), [ARCHITECTURE](../platform/docs/ARCHITECTURE.md),
[DESIGN](../platform/docs/DESIGN.md),
[ADR 0002](../platform/docs/decisions/0002-server-side-simulation.md),
[ADR 0003](../platform/docs/decisions/0003-repo-split-and-org.md),
[ADR 0006](../platform/docs/decisions/0006-sibling-clone-orchestration.md),
[ADR 0007](../platform/docs/decisions/0007-vite-for-app-repos.md),
[ADR 0009](../platform/docs/decisions/0009-i18n-id-first.md),
[ADR 0010](../platform/docs/decisions/0010-contracts-in-platform.md).

## Rules

- No credentials in any file, prompt, commit or log.
- No internal MRT hosts, internal systems or databases; reference data only from public
  https://www.jakartamrt.co.id (or cited public sources).
- Disclaimer visible without scrolling on every view, both languages.
- No hard-coded UI text; all strings from catalogs, ID first.
- Never show severity or status by color alone; controls keyboard-operable.
- Go never in frontend; one framework only (React + Vite).
- Conventional Commits, one logical change per commit, no co-author lines.
- Run `bash ../platform/scripts/check-secrets.sh .` before every commit.
- Private repo only; no deploy, no hosting.

## Requirements

Owned (PRD `DASH`, `../platform/docs/PRD.md`):

- DASH-01 headway panel: recent departures, current vs scheduled headway
- DASH-02 platform load panel: waiting count and crowd level per track
- DASH-03 facility status panel grouped by level
- DASH-04 alert feed, newest first, cleared alerts marked
- DASH-05 train panel: state, track, load, delay
- DASH-06 time controls: 1x/10x/30x/60x, pause/resume, jump, day type
- DASH-07 incident controls: facility_out_of_service, train_delay, clear
- DASH-08 every control shows API result (ack, reject, timeout)
- DASH-09 header: sim time, day type, speed, connection status
- DASH-10 link to 3D viewer (configurable URL) and back to landing page
- DASH-11 mock mode plays recorded fixture, controls disabled with notice
- DASH-12 auto-reconnect and resync from snapshot
- DASH-13 station selector (Phase 2)
- DASH-14 line panel (Phase 3)
- DASH-15 disclaimer visible without scrolling
- DASH-16 Lottie splash on first load

Applicable NFRs: NFR-04 mid-run join, NFR-07 incident propagation ≤ 2 s, NFR-09 i18n ID/EN,
NFR-10 disclaimer, NFR-11 Lottie splash, NFR-12 data provenance, NFR-13 no credentials,
NFR-14 private only, NFR-15 contract-first, NFR-16 one framework, NFR-17 standalone repo,
NFR-18 quality gates, NFR-20 desktop Chrome ≥ 1280×800, NFR-22 readable status,
NFR-23 no official-product impression.
