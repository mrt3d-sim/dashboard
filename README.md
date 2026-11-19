# dashboard

2D operations panel for the MRT Jakarta 3D station simulation: headway, platform load, facility
status, alert feed, trains, plus demo time and incident controls.

> Concept/demo — not an official MRT Jakarta product; data simulated.
> Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.

## Why

The presenter drives the demo from this panel while the 3D viewer shows the same simulated state.
Both read the same API stream, so they stay consistent.

## How it fits

- Reads live state from the `api` repo (REST + WebSocket); never talks to the simulator directly.
- Sends demo commands (speed, pause, jump, inject/clear incident) through the `api`.
- Runs alone in mock mode, playing a recorded fixture with controls disabled.
- Stack: React + Vite (ADR 0007). Dev port 5173.

## Owned requirements

DASH-01 to DASH-16 (see `CLAUDE.md` for the list and applicable NFRs).

## Links

- Agent guide: [CLAUDE.md](CLAUDE.md)
- Setup: [SETUP.md](SETUP.md)
- Platform docs: `../platform/docs/PRD.md`, `../platform/docs/ARCHITECTURE.md`, `../platform/docs/DESIGN.md`

No product code exists yet; this repo is a Phase 0 skeleton.
