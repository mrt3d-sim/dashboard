# SETUP — dashboard (MacBook, from zero)

Machine-level setup (Homebrew, Node, Docker, gh) is in `../platform/docs/SETUP-MACBOOK.md`. Do that
first. This file covers only this repo. Recommended sibling folder is `~/code/mrt3d-sim/`; any
folder works as long as `platform` and `dashboard` sit side by side.

## Steps

1. Clone: `gh repo clone mrt3d-sim/dashboard` into the sibling folder next to `platform`
   (`~/code/mrt3d-sim/` by default; any sibling folder works).
2. Install Node and pnpm: `brew install node@24 pnpm`. node@24 is keg-only, so add
   `export PATH="/opt/homebrew/opt/node@24/bin:$PATH"` to `~/.zshrc` (see the platform setup doc).
   Do not install global npm packages; tools are project devDependencies (pinned in Phase 1).
3. Copy env: `cp .env.example .env` and fill values (all local).
4. Install and run (planned — Phase 1, no product code yet):
   - `pnpm install`
   - `pnpm dev:mock` for standalone mock mode (no API needed), open http://localhost:5173
   - `pnpm dev` to use the real `api` on localhost:8080 (start it from `platform` with `make up`)
5. Before each commit: `bash ../platform/scripts/check-secrets.sh .`

Use desktop Chrome at 1280×800 or larger.

> Concept/demo — not an official MRT Jakarta product; data simulated.
