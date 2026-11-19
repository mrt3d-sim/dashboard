# SETUP — dashboard (MacBook, from zero)

Machine-level setup (Homebrew, Node, Docker, gh) is in `../platform/docs/SETUP-MACBOOK.md`. Do that
first. This file covers only this repo. Recommended sibling folder is `~/code/mrt3d-sim/`; any
folder works as long as `platform` and `dashboard` sit side by side.

## Steps

1. Clone: `gh repo clone mrt3d-sim/dashboard` next to `platform`.
2. Install Node (current LTS) with Homebrew: `brew install node`.
3. Copy env: `cp .env.example .env` and fill values (all local).
4. Install and run (planned — Phase 1, no product code yet):
   - `npm install`
   - `npm run dev:mock` for standalone mock mode (no API needed), open http://localhost:5173
   - `npm run dev` to use the real `api` on localhost:8080 (start it from `platform` with `make up`)
5. Before each commit: `bash ../platform/scripts/check-secrets.sh .`

Use desktop Chrome at 1280×800 or larger.

> Concept/demo — not an official MRT Jakarta product; data simulated.
