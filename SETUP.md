# SETUP — dashboard (MacBook, from zero)

No access to `platform`? The README's Run it steps are enough.

Machine-level setup (Homebrew, Node, Docker, gh) is in `../platform/docs/SETUP-MACBOOK.md`, in the
private companion repo `platform` (members only). Do that first. This file covers only this repo.
Recommended sibling folder is `~/code/mrt3d-sim/`; any folder works as long as
`platform` and `dashboard` sit side by side.

## Steps

1. Clone: `git clone https://github.com/mrt3d-sim/dashboard` into the sibling folder next to `platform`,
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
     (first run needs `pnpm exec playwright install chromium`). The e2e suite starts its own servers on ports 4172,
     4173 and 4183 and stops when one is taken; `PW_MOCK_PORT`, `PW_LIVE_PORT` and `PW_AUTH_PORT` choose others
   - Live acceptance: see below
5. Before each commit: `bash ../platform/scripts/check-secrets.sh .`

## Image for hosting

After a green run on `main` that changes more than documents, CI publishes `ghcr.io/mrt3d-sim/dashboard` (tags: `main` and the commit; linux/amd64). The
addresses in `.env.example` are fixed when an image is built, so this one is built for the stand-in domain
`base-domain.invalid`, and `start.sh` puts `BASE_DOMAIN` in its place when the container starts:

`docker run -e BASE_DOMAIN=sim.example.org -p 5173:5173 ghcr.io/mrt3d-sim/dashboard:main`

| App | Address with `BASE_DOMAIN=sim.example.org` |
|---|---|
| Landing page | `https://sim.example.org` |
| This dashboard | `https://dash.sim.example.org` |
| Viewer | `https://3d.sim.example.org` |
| `api` | `https://api.sim.example.org`, stream `wss://api.sim.example.org/api/v1/stream` |
| `auth` | `https://auth.sim.example.org` |

Without `BASE_DOMAIN`, or with anything but a domain in lower case, the container stops and says so. The container speaks
plain HTTP; HTTPS comes from a proxy in front of it. An image built with other addresses, such as the one of the compose
stack, has no stand-in and needs no `BASE_DOMAIN`.

## Live acceptance

`e2e/live.spec.ts` drives a running stack. It resets the simulation, so run it against a throwaway one, not the
one you work with. No address has a default: without one of the required variables the run stops and names it.

`LIVE_API=1 DASHBOARD_URL=<url> API_BASE_URL=<url> AUTH_URL=<url> DEMO_BEARER=<access token> pnpm exec playwright test`

| Variable | Default | What it is |
|---|---|---|
| `DEMO_BEARER` | none, required | Access token of an account with `sim.control`: `docker compose -p <name> exec -T auth /auth token mint --login <username>` in `platform` (valid for 10 minutes) |
| `API_BASE_URL` | none, required | The `api` |
| `DASHBOARD_URL` | none, required | This app, built with the addresses of that stack |
| `AUTH_URL` | none, required | `auth`; the test puts the session cookie on its host |
| `PLATFORM_DIR` | `../platform` | Where `docker compose` runs for the two steps below |
| `COMPOSE_PROJECT_NAME` | none, required for `timeout` and `reconnect` | Read by `docker compose` itself: the project whose services are stopped and restarted |
| `LIVE_STEP` | none | One step alone: `timeout` stops and starts the simulator, `reconnect` restarts the `api`, `replay` needs an `api` with `REPLAY_FIXTURE` |

Addresses have no slash at the end. A second stack needs its own project name, other published ports (an override
file: `ports: !override [...]`, because compose adds to a list otherwise) and its addresses in
`AUTH_PUBLIC_ORIGIN`, `AUTH_ALLOWED_ORIGINS`, `AUTH_ADMIN_URL` and `CORS_ALLOWED_ORIGINS`. `docker compose -p <name>
down -v` removes it.

Use desktop Chrome at 1280×800 or larger.

> Concept/demo — not an official MRT Jakarta product. All operational data is simulated.
