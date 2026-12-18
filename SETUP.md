# SETUP — dashboard (MacBook, from zero)

Machine-level setup (Homebrew, Node, Docker, gh) is in `../platform/docs/SETUP-MACBOOK.md`, in the
private companion repo `platform` (members only). Do that first. This file covers only this repo.
Recommended sibling folder is `~/code/mrt3d-sim/`; any folder works as long as
`platform` and `dashboard` sit side by side.

## Steps

1. Clone: `gh repo clone mrt3d-sim/dashboard` into the sibling folder next to `platform`,
   the private companion repo (members only; contracts, fixture, compose stack, check-secrets)
   (`~/code/mrt3d-sim/` by default; any sibling folder works).
2. Install Node and pnpm: `brew install node@24 pnpm`. node@24 is keg-only, so add
   `export PATH="/opt/homebrew/opt/node@24/bin:$PATH"` to `~/.zshrc` (see the platform setup doc).
   Do not install global npm packages; tools are pinned project devDependencies.
   `.nvmrc` pins Node 26 — `nvm use`.
3. Copy env: `cp .env.example .env` and fill values (all local).
4. Install and run:
   - `pnpm install`
   - `pnpm dev:mock` for standalone mock mode (no API needed), open http://localhost:5173
   - demo fallback: open http://localhost:5173/?mockRate=10 (fixture at 10x: first alert after ~1 min,
     full loop ~5.5 min; default rate is 1x = 55 min)
   - `pnpm dev` to use the real `api` on localhost:8080 (start it from `platform` with `make up`)
   - `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e` to run all checks
     (first run needs `pnpm exec playwright install chromium`)
   - Live acceptance with the compose stack up (`make up`, `make demo-reset` in `platform`):
     `LIVE_API=1 pnpm exec playwright test --project live-api`
5. Before each commit: `bash ../platform/scripts/check-secrets.sh .`

Use desktop Chrome at 1280×800 or larger.

> Concept/demo — not an official MRT Jakarta product; data simulated.
