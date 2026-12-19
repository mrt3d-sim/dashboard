# SETUP — dashboard (MacBook, from zero)

No access to `platform`? The README's Run it steps are enough.

Machine-level setup (Homebrew, Node, Docker, gh) is in `../platform/docs/SETUP-MACBOOK.md`, in the
private companion repo `platform` (members only). Do that first. This file covers only this repo.
Recommended sibling folder is `~/code/mrt3d-sim/`; any folder works as long as
`platform` and `dashboard` sit side by side.

## Steps

1. Clone: `gh repo clone mrt3d-sim/dashboard` into the sibling folder next to `platform`,
   the private companion repo (members only; contracts, fixture, compose stack, check-secrets)
   (`~/code/mrt3d-sim/` by default; any sibling folder works).
2. Install Node and pnpm: `brew install node pnpm`. Node 24 or newer; `.nvmrc` pins 26.
   Do not install global npm packages; tools are pinned project devDependencies.
3. Copy env: `cp .env.example .env` and fill values (all local). For sign-in with the compose stack:
   `VITE_AUTH_URL=http://localhost:8083`; empty, the live controls stay closed and the recording still plays.
4. Install and run:
   - `pnpm install`
   - `pnpm dev:mock` for standalone mock mode (no API needed), open http://localhost:5173
   - demo fallback: open http://localhost:5173/?mockRate=10 (fixture at 10x: first alert after ~1 min,
     full loop ~5.5 min; default rate is 1x = 55 min)
   - `pnpm dev` to use the real `api` on localhost:8080 (start it from `platform` with `make up`)
   - `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e` to run all checks
     (first run needs `pnpm exec playwright install chromium`)
   - Live acceptance with the compose stack up (`make up`, `make demo-reset` in `platform`):
     `LIVE_API=1 DEMO_BEARER=<access token> pnpm exec playwright test --project live-api`. The token is one
     of an account that may control the simulation:
     `docker compose exec -T auth /auth token mint --login <username>` in `platform` (valid for 10 minutes)
5. Before each commit: `bash ../platform/scripts/check-secrets.sh .`

Use desktop Chrome at 1280×800 or larger.

> Concept/demo — not an official MRT Jakarta product. All operational data is simulated.
