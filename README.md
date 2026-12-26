# dashboard

The 2D operations panel and demo controls of MRT3D Sim, a simulated MRT Jakarta station.

> **Concept/demo — not an official MRT Jakarta product. All operational data is simulated.**

Live: **https://dash.mrt3d.didapatria.com**, no account needed to watch. 3D view: https://3d.mrt3d.didapatria.com. About the project:
https://mrt3d.didapatria.com/en/.

![MRT3D Sim — simulated Bundaran HI station, 3D view; the train's arrival is sped up 3x](https://raw.githubusercontent.com/mrt3d-sim/viewer/main/docs/media/demo-light.gif)

*Simulation recording: a train arrives (sped up 3x), an escalator goes out of service, and the dashboard alert leads to it in 3D (real time, with cuts).*

## What it is

MRT3D Sim simulates a day at Bundaran HI station: trains, passengers, lifts and
escalators. This dashboard is the control room view of that simulation. It shows headway, platform
load, facility status, alerts and trains, and lets a signed-in operator change the clock, pause, and
inject or clear incidents while the 3D viewer shows the same state. Everybody else sees the same live
data and can play a recording of the morning peak, with its own controls. It reads everything from the
`api` and also runs on its own from that recording. Part of the
[mrt3d-sim](https://github.com/mrt3d-sim) project.

The accessibility button in the header reads the open view aloud with a voice of the browser. It also offers larger text, wider spacing
("Easier to read"), high contrast and less motion. These choices hold in the other parts of MRT3D Sim too. The panel is one file for all of
them: `src/header/a11y.js` and `src/styles/a11y.css` are synced copies.

| Light | Dark |
| --- | --- |
| ![Station view in light theme: 19 of 20 facilities in service, an escalator alert with the Show in 3D link, the track chart with trains, people on the platform, departures and the incident on one time axis, and the platform table](docs/media/station-light-en.png) | ![Station view in dark theme: 19 of 20 facilities in service, an escalator alert with the Show in 3D link, the track chart with trains, people on the platform, departures and the incident on one time axis, and the platform table](docs/media/station-dark-en.png) |
| ![Station view in light theme in Indonesian: 19 of 20 facilities in service, an escalator alert with the Lihat di 3D link, the track chart with trains, people on the platform, departures and the incident on one time axis, and the platform table](docs/media/station-light-id.png) | ![Station view in dark theme in Indonesian: 19 of 20 facilities in service, an escalator alert with the Lihat di 3D link, the track chart with trains, people on the platform, departures and the incident on one time axis, and the platform table](docs/media/station-dark-id.png) |
| ![All-stations view in light theme: North–South line map with Bundaran HI simulated, station summary and the active alert](docs/media/network-light-en.png) | ![All-stations view in dark theme: North–South line map with Bundaran HI simulated, station summary and the active alert](docs/media/network-dark-en.png) |

| Facilities | What the clock says |
| --- | --- |
| ![Facilities page in light theme: escalator 2 out of service since 07:05 on top, then the groups with their counts, such as escalator 5/6](docs/media/facilities-light-en.png) | ![Station view in Indonesian with the clock pressed: a panel says that this is the peak-hour recording, played in this browser at 1×, with the buttons Jeda and Lihat waktu nyata](docs/media/recording-light-id.png) |

All pictures show the peak-hour recording without an account: 07:08, with escalator ESC-P2 out of service, and 07:33 for the last one.

![Dashboard and 3D view side by side at the same second of the recording: escalator 2 stops, the dashboard raises an alert, and the escalator turns red in 3D](https://raw.githubusercontent.com/mrt3d-sim/viewer/main/docs/media/same-mode.gif)

*The dashboard and the 3D view at the same second of the recording. The links between them carry it.*

## Run it

Standalone, no API needed. Node 24 or newer; `.nvmrc` pins 26. Also needs pnpm.

```bash
pnpm install
pnpm dev:mock   # open http://localhost:5173 (or /?mockRate=10 to play 10x faster)
```

Some links lead to the other apps: the project mark to the landing page (port 4321), "Lihat di 3D" and the 3D icon
to the viewer (port 5174). They work only while those apps run too.

Full stack (simulator, API, `auth`, `cms`, viewer, this dashboard, API docs and landing page): `make up` in the private
companion repo `platform` (members only), then `pnpm dev`.

## Licence

Code: MIT ([LICENSE](LICENSE)). Docs, Markdown and generated assets: CC BY 4.0
([LICENSE-docs](LICENSE-docs)). Third-party parts keep their own licence: the fonts Archivo and Sometype
Mono (SIL OFL 1.1, via `@fontsource-variable`), Lucide icons (ISC).

## How it fits

- Reads live state from the `api` repo (REST + WebSocket); never talks to the simulator directly.
- Sends demo commands (speed, pause, jump, inject/clear incident) through the `api`, for people who are
  signed in and hold the permission `sim.control`.
- The sign-in page belongs to the `auth` repo. This app links to it, asks `auth` who is signed in, and sends the
  session cookie with each command. Only the live controls need an account, because they change the simulation for
  everybody. There is no sign-up: an owner creates accounts or sends invitations. Without `VITE_AUTH_URL` nobody
  can sign in.
- Mock mode plays the recorded fixture (`public/mock/`) and calls no service.
- Stack: React + Vite, TypeScript strict. Dev port 5173.

## Views and behaviour

- Views: Semua stasiun (all stations), Stasiun (overview), Kereta, Fasilitas, Insiden and Kontrol,
  each with its own address (`/#trains`, `/#controls`, ...). Bahasa Indonesia by default, English
  toggle; light, dark or system theme.
- Account: last in the header, "Masuk" / "Sign in", or a round button with the person's picture (initials when there is none). Its menu has the name and
  role, "Akun saya" / "My account" (a page of `auth`), "Admin" for people with rights there, and "Keluar" /
  "Sign out". On a phone it is in the header menu.
- Live controls: a visitor reads that they need sign-in, a signed-in person without the permission
  that the account may not control. When the session runs out, the dashboard renews it once, then says
  that it has ended.
- Mode chip beside the clock, always there: "Waktu nyata" / "Real time", "Simulasi 10×" / "Simulation 10×",
  "Dijeda" / "Paused", "Rekaman jam sibuk" / "Peak-hour recording", or the state of the connection.
- Recording: the dashboard opens in real time at any hour, like the 3D view, unless `?replay=` says otherwise.
  "Lihat jam sibuk" / "See the peak hour" switches this browser tab to the recording (a weekday morning, 06:55 to 07:50,
  about 2 MB, loaded on request). The button stands in Kontrol for everybody who may not use the live controls, and on
  the station view while the station is closed. Pause, speed, jump and the preset "Insiden" /
  "Incident", which goes to just before an escalator fails, act on the playback only; nothing is sent.
  "Lihat waktu nyata" / "See real time" returns to the live stream.
- The past: the chart and the figures of the last hour are full as soon as they are there, after a jump and in the
  recording too. The stream leaves the past out, so the page asks for it after each `snapshot`
  (`GET /api/v1/state?history=true`: the 110 minutes before it, about 1 KB compressed) and counts on from there every 15 s.
  Until the answer, five seconds at most, they say "Menunggu data…" / "Waiting for data…"; a later answer still fills them.
  The recording has its own in `public/mock/bhi-weekday-am-peak.history.json`. Before 05:00 the chart says
  "Stasiun tutup" / "Station closed". "Belum terekam" / "Not recorded" is left for what nobody can say, as with an older `api`.
- `?replay=` in the address says what the tab shows, and the switch keeps it up to date. `replay=<unix seconds>`
  plays the recording as if its first message had played at that moment, so two tabs with the same number, or this
  dashboard and the viewer, show the same second; it goes round every 3301 seconds. `replay=off`, anything else and
  no parameter mean the live stream. After pause, speed or a jump the address keeps its number; the links to the
  viewer always carry the current one.
- Facilities: what is out of service stands on top, with the time it stopped. The rest is grouped by type with a count,
  such as 5/6; groups of more than three start closed. "Cari fasilitas" / "Search facilities" finds by name, type, level or ID.
- Guided tour: six steps, by itself on the first visit to the station view, again with "Buka tur" / "Open the tour" under
  "Bantuan" / "Help".
- Demo fallback: mock mode plays the same recording at 1x (55 min, first alert after ~10 min).
  `/?mockRate=10` starts at 10x (first alert after ~1 min, full loop ~5.5 min).
- Shortcuts on every view, except while typing: `P` pauses and resumes, `1` to `6` open the views in
  rail order (also listed under Bantuan). "Pintasan satu tombol" / "Single-key shortcuts" turns them
  off (WCAG 2.1.4); stored in `localStorage` as `shortcuts` = `on` | `off`, like the viewer's.
- While an incident is active, jump, day type and return to real time take a second press in the
  same button ("Tekan lagi" / "Press again"), because each rebuilds the day and clears incidents.
  Esc or any other control calls it off.
- "Lihat di 3D" on an alert, and on the row it leads to, opens
  `<VITE_VIEWER_URL>/?focus=<facility id | train id>` in the one 3D tab `mrt3d-viewer`. A crowded
  platform has no focus id, so its alert has no such link.
- Links to the viewer also carry `replay=`, worked out at the moment of the press.
- Theme and language hold in every app of the project. A choice in a menu goes into the cookie `mrt3d_prefs`, for
  example `theme=dark&lang=en`, which all of them read. Every link to another app and the sign-out form also carry
  `theme=<light|dark|system>&lang=<id|en>`, for browsers that keep no cookies.
- When the dashboard opens, this counts, in this order: `theme` and `lang` in the address (once: they go into the
  cookie and leave the address bar, other parameters stay), the cookie, the dashboard's own copy in `localStorage`,
  then the system theme and Bahasa Indonesia. `public/head.js` does this before first paint; it is a file, not an inline
  script, so the page works under a policy without `'unsafe-inline'` for scripts (`e2e/csp.spec.ts`).

## Development

- Setup from zero: [SETUP.md](SETUP.md). Agent guide and full command list: [CLAUDE.md](CLAUDE.md).
- Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`; live, against a throwaway stack:
  [SETUP.md, Live acceptance](SETUP.md#live-acceptance).
- CI: a push to `main` takes about 3 minutes (December 2026); one that changes only documents skips the browser tests,
  the image and its publishing.
- Compose: `make up` in `platform`, then `make demo-reset DEMO_LOGIN=<username>` with an account that may control the
  simulation; dashboard on http://localhost:5173 (built by `Dockerfile`).
- Hosting: CI publishes the image `ghcr.io/mrt3d-sim/dashboard` from `main`
  ([SETUP.md, Image for hosting](SETUP.md#image-for-hosting)).

## Status

Phase 1 complete and accepted live against the real `api` and simulator
([acceptance record](docs/acceptance/2026-11-21-m1.4.md)). Since then: light and dark theme,
navigation rail (bottom bar on a phone), key figures, one chart of trains, people, departures and incidents on the same time axis, the timetable as departures per hour, a guided tour on the first visit (again from Help), alerts that open the row of
their cause, a sortable train table, facilities by type with a search and what is out of service on top, all-stations view, a station menu in the
header that lists the 13 North–South stations, sign-in for the live controls, an account menu, and
"Lihat jam sibuk" / "See the peak hour" without an account. Only Bundaran HI is simulated and can be opened.
