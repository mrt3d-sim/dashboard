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
   - Live acceptance: see below
5. Before each commit: `bash ../platform/scripts/check-secrets.sh .`

## Live acceptance

`e2e/live.spec.ts` drives a running stack. It resets the simulation, so run it against a throwaway one, not the
one you work with:

`LIVE_API=1 DEMO_BEARER=<access token> pnpm exec playwright test --project live-api`

| Variable | Default | What it is |
|---|---|---|
| `DEMO_BEARER` | none | Access token of an account with `sim.control`: `docker compose exec -T auth /auth token mint --login <username>` in `platform` (valid for 10 minutes) |
| `API_BASE_URL` | `http://localhost:8080` | The `api` |
| `DASHBOARD_URL` | `http://localhost:5173` | This app, built with the addresses of that stack |
| `AUTH_URL` | `http://localhost:8083` | `auth`; the test puts the session cookie on its host |
| `PLATFORM_DIR` | `../platform` | Where `docker compose` runs for the two steps below |
| `COMPOSE_PROJECT_NAME` | `mrt3d-sim` | Read by `docker compose` itself: the project whose services are stopped and restarted |
| `LIVE_STEP` | none | One step alone: `timeout` stops and starts the simulator, `reconnect` restarts the `api`, `replay` needs an `api` with `REPLAY_FIXTURE` |

Addresses have no slash at the end. A second stack needs its own project name, other published ports (an override
file: `ports: !override [...]`, because compose adds to a list otherwise) and its addresses in
`AUTH_PUBLIC_ORIGIN`, `AUTH_ALLOWED_ORIGINS`, `AUTH_ADMIN_URL` and `CORS_ALLOWED_ORIGINS`. `docker compose -p <name>
down -v` removes it.

Use desktop Chrome at 1280×800 or larger.

> Concept/demo — not an official MRT Jakarta product. All operational data is simulated.
