# dashboard

2D operations panel for the MRT Jakarta 3D station simulation: headway, platform load, facility
status, alert feed, trains, plus demo time and incident controls. Views: Stasiun (overview), Kereta,
Fasilitas, Insiden and Kontrol, each with its own address (`/#trains`, `/#controls`, ...).

> Concept/demo — not an official MRT Jakarta product; data simulated.
> Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.

## Why

The presenter drives the demo from this panel while the 3D viewer shows the same simulated state.
Both read the same API stream, so they stay consistent.

## How it fits

- Reads live state from the `api` repo (REST + WebSocket); never talks to the simulator directly.
- Sends demo commands (speed, pause, jump, inject/clear incident) through the `api`.
- Runs alone in mock mode, playing a recorded fixture with controls disabled (a copy of
  `../platform/contracts/fixtures/bhi-weekday-am-peak.ndjson` from the private companion repo
  `platform`, members only, in `public/mock/`).
- Stack: React + Vite (ADR 0007). Dev port 5173.

## Owned requirements

DASH-01 to DASH-16 (see `CLAUDE.md` for the list and applicable NFRs).

## Links

- Agent guide: [CLAUDE.md](CLAUDE.md)
- Setup: [SETUP.md](SETUP.md)
- Platform docs (private companion repo `platform`, members only): `../platform/docs/PRD.md`, `../platform/docs/ARCHITECTURE.md`, `../platform/docs/DESIGN.md`

## Status

Phase 1 (M1.4) complete: all panels, controls, i18n (ID/EN), splash, mock mode and reconnect work,
and the milestone was accepted live against the real `api` and simulator
(see `docs/acceptance/2026-11-21-m1.4.md`). The
direction B redesign is in since 2026-12-17: light and dark theme, navigation rail (bottom bar on a
phone), KPI cards, track-occupancy chart, one clock with its mode, alerts that open the row of their
cause, sortable Peron / Kereta / Fasilitas tables. Station selector (DASH-13) and line panel (DASH-14) are
later phases.

## Run

- Standalone: `pnpm install && pnpm dev:mock`, open http://localhost:5173.
- Demo fallback: the fixture plays at 1x (55 min, first alert after ~10 min). Open
  http://localhost:5173/?mockRate=10 for 10x playback (first alert after ~1 min, full loop ~5.5 min);
  the Controls panel shows the playback rate when it is not 1.
- Against the api: `pnpm dev` with the stack up (`make up` in `../platform`, the private companion repo `platform`, members only).
- In the compose stack: `docker compose --profile simulator --profile api --profile dashboard up -d --build --wait`
  from `../platform`, then `make demo-reset`; dashboard on http://localhost:5173 (built by `Dockerfile`).
- Shortcuts on every view, except while typing: `P` pauses and resumes, `1` to `6` open the views in rail order, `1` = Semua stasiun (also under Bantuan).
  "Pintasan satu tombol" / "Single-key shortcuts" there turns them off (WCAG 2.1.4); stored in `localStorage` as
  `shortcuts` = `on` | `off`, like the viewer's.
- While an incident is active, jump, day type and return to real time take a second press in the same button ("Tekan
  lagi" / "Press again"), because each rebuilds the day and clears incidents. Esc or any other control calls it off.
- "Lihat di 3D" on an alert, and on the row it leads to, opens `<VITE_VIEWER_URL>/?focus=<facility id | train id>` in the
  one 3D tab `mrt3d-viewer`. A crowded platform has no focus id, so its alert has no such link.
- Theme and language: default theme follows the system. Links to the viewer and the landing page add
  `theme=<light|dark|system>&lang=<id|en>`; arriving with those parameters, the dashboard stores them in
  `localStorage` before first paint and removes them from the address bar (other parameters stay).
- Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`; live:
  `LIVE_API=1 pnpm exec playwright test --project live-api` (stack must be up).

## Licence

Public repo; no deploy, no hosting. Code: MIT ([LICENSE](LICENSE)). Docs, Markdown and generated
assets: CC BY 4.0 ([LICENSE-docs](LICENSE-docs)). Third-party sources keep their own licence.
