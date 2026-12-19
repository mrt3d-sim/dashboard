# dashboard

The 2D operations panel and demo controls of MRT3D Sim, a simulated MRT Jakarta station.

> **Concept/demo — not an official MRT Jakarta product; data simulated.**
> Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.

![MRT3D Sim — simulated Bundaran HI station, 3D view](https://raw.githubusercontent.com/mrt3d-sim/viewer/main/docs/media/demo-light.gif)

*Simulation recording: a train arrives, an escalator goes out of service, and the dashboard alert leads to it in 3D.*

## What it is

MRT3D Sim simulates a day at Bundaran HI station: trains, passengers, lifts and
escalators. This dashboard is the control room view of that simulation. It shows headway, platform
load, facility status, alerts and trains, and lets a presenter change the clock, pause, and inject or
clear incidents while the 3D viewer shows the same state. It reads everything from the `api` and
also runs on its own, replaying a recording of the morning peak. Part of the
[mrt3d-sim](https://github.com/mrt3d-sim) project.

| Light | Dark |
| --- | --- |
| ![Station view in light theme: 19 of 20 facilities in service, an escalator alert with the Show in 3D link, track occupancy, platform table and simulation controls](docs/media/station-light-en.png) | ![Station view in dark theme: 19 of 20 facilities in service, an escalator alert with the Show in 3D link, track occupancy, platform table and simulation controls](docs/media/station-dark-en.png) |
| ![Station view in light theme in Indonesian: 19 of 20 facilities in service, an escalator alert with the Lihat di 3D link, track occupancy, platform table and simulation controls](docs/media/station-light-id.png) | ![Station view in dark theme in Indonesian: 19 of 20 facilities in service, an escalator alert with the Lihat di 3D link, track occupancy, platform table and simulation controls](docs/media/station-dark-id.png) |
| ![All-stations view in light theme: North–South line map with Bundaran HI simulated, station summary and the active alert](docs/media/network-light-en.png) | ![All-stations view in dark theme: North–South line map with Bundaran HI simulated, station summary and the active alert](docs/media/network-dark-en.png) |

The recording at 07:07, with escalator ESC-P2 out of service: station view in English and
in Bahasa Indonesia, then all stations.

## Run it

Standalone, no API needed. Node 24 or newer; `.nvmrc` pins 26. Also needs pnpm.

```bash
pnpm install
pnpm dev:mock   # open http://localhost:5173 (or /?mockRate=10 to play 10x faster)
```

Full stack (simulator, api, viewer, dashboard): `make up` in the private companion repo `platform`
(members only), then `pnpm dev`.

## Licence

Code: MIT ([LICENSE](LICENSE)). Docs, Markdown and generated assets: CC BY 4.0
([LICENSE-docs](LICENSE-docs)). Third-party parts keep their own licence: Archivo font (SIL OFL 1.1,
via `@fontsource-variable/archivo`), Lucide icons (ISC).

## How it fits

- Reads live state from the `api` repo (REST + WebSocket); never talks to the simulator directly.
- Sends demo commands (speed, pause, jump, inject/clear incident) through the `api`.
- Mock mode plays a recorded fixture (`public/mock/`) with controls disabled and a notice.
- Stack: React + Vite, TypeScript strict. Dev port 5173.

## Views and behaviour

- Views: Semua stasiun (all stations), Stasiun (overview), Kereta, Fasilitas, Insiden and Kontrol,
  each with its own address (`/#trains`, `/#controls`, ...). Bahasa Indonesia by default, English
  toggle; light, dark or system theme.
- Demo fallback: the fixture plays at 1x (55 min, first alert after ~10 min). `/?mockRate=10` plays
  10x (first alert after ~1 min, full loop ~5.5 min); the Controls panel shows the rate when it is
  not 1.
- Shortcuts on every view, except while typing: `P` pauses and resumes, `1` to `6` open the views in
  rail order (also listed under Bantuan). "Pintasan satu tombol" / "Single-key shortcuts" turns them
  off (WCAG 2.1.4); stored in `localStorage` as `shortcuts` = `on` | `off`, like the viewer's.
- While an incident is active, jump, day type and return to real time take a second press in the
  same button ("Tekan lagi" / "Press again"), because each rebuilds the day and clears incidents.
  Esc or any other control calls it off.
- "Lihat di 3D" on an alert, and on the row it leads to, opens
  `<VITE_VIEWER_URL>/?focus=<facility id | train id>` in the one 3D tab `mrt3d-viewer`. A crowded
  platform has no focus id, so its alert has no such link.
- Links to the viewer and the landing page add `theme=<light|dark|system>&lang=<id|en>`; arriving
  with those parameters, the dashboard stores them in `localStorage` before first paint and removes
  them from the address bar (other parameters stay).

## Development

- Setup from zero: [SETUP.md](SETUP.md). Agent guide and full command list: [CLAUDE.md](CLAUDE.md).
- Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`; live:
  `LIVE_API=1 pnpm exec playwright test --project live-api` (stack must be up).
- Compose: `docker compose --profile simulator --profile api --profile dashboard up -d --build --wait`
  from `platform`, then `make demo-reset`; dashboard on http://localhost:5173 (built by `Dockerfile`).

## Status

Phase 1 complete and accepted live against the real `api` and simulator
([acceptance record](docs/acceptance/2026-11-21-m1.4.md)). Since then: light and dark theme,
navigation rail (bottom bar on a phone), KPI cards, track-occupancy chart, alerts that open the row of
their cause, sortable platform / train / facility tables, all-stations view, and a station menu in
the header that lists the 13 North–South stations. Only Bundaran HI is simulated and can be opened.
