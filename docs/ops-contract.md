# Ops contract

> Index: [README.md](README.md) 
> Env names: [env-variable.md](env-variable.md) 
> Dissemination channels: [dissemination-posture.md](dissemination-posture.md) 
> Last updated: 2026-12-05

This document states operational requirements for local run, staging, and
production. Long runbooks may stay in the local `docs/ops/` feeder.

Exchange-channel posture (AMHS Extended/FTBP for international IWXXM, WIS2
supplementary, eDIS TAC/backup until NWS confirms IWXXM) lives in
[dissemination-posture.md](dissemination-posture.md). F16–F19 product drawers
remain superseded; the posture doc still governs emit rules and future
connectors.

## Terms

| Term | Meaning |
|------|---------|
| DOKS | DigitalOcean Kubernetes Service |
| BYOC | Bring Your Own Credentials for one dissemination send |
| Profile JSON | Non-secret runtime config under `config/deploy/profiles/` |

## Tooling bar

| Tool | Version / note |
|------|----------------|
| Python | 3.12 |
| Node.js | 22 |
| uv | Workspace install |
| pnpm | From root `packageManager` via corepack |
| Rust | Optional; needed for native maturin builds |
| Docker Compose | Optional local stack |

On macOS, install system packages from the root `Brewfile`, then run
`make install`.

## Local quick start

1. Copy `config/env.example` to `.env`.
2. Set Auth keys and `DATABASE_URL` per [env-variable.md](env-variable.md).
3. Export `METAR_CONFIG_ENV=local`.
4. Run `make install`.
5. Run `make dev`.

Default local URLs:

| Service | URL |
|---------|-----|
| Frontend | `http://localhost:18000` |
| API | `http://localhost:18001` |

`make dev` starts the API from `apps/backend` and the Vite UI from
`apps/frontend`.

## Docker Compose quick start

1. Copy `config/env.example` to `.env`.
2. Run `docker compose up --build`.

Compose runs Postgres, backend, and frontend. Auth stays inside the API image.
Leave `DATABASE_URL` blank to use the bundled database service. Override the URL
to point at another Postgres host.

## Repository layout (ops view)

| Path | Role |
|------|------|
| `apps/backend` | FastAPI convert, validate, auth, dissemination |
| `apps/frontend` | Operator UI |
| `apps/worker` | Near-realtime ingest |
| `apps/e2e` | Playwright tests |
| `packages/*` | Libraries |
| `vendor/schemas` | Read-only schema snapshots |
| `config/deploy/doks` | Staging and prod Kubernetes overlays |
| `config/profiles` | Conversion profile catalog for the API image |
| `config/rules` | Issue catalog and provenance map |
| `config/engineering` | Coverage surface inventories |

## Environment sync (required outcomes)

1. Keep secret names aligned across local `.env`, DOKS secrets, and CI.
2. Keep non-secret URLs and CORS lists in `config/deploy/profiles/` JSON.
3. Run `make env-check` after local secret edits.
4. Do not commit secrets.
5. Prefer DOKS hosts for live Auth redirect URLs. Do not re-add retired Render
 hosts.

### Secret surfaces

| Surface | Holds |
|---------|-------|
| Local `.env` | Publishable and secret Auth keys, `DATABASE_URL`, admin bootstrap |
| DOKS secrets | Same secret names for API and worker |
| GitHub Actions secrets | CI and deploy credentials only |

### Deprecated names

Do not set retired Auth key aliases after the shim window ends. See
[env-variable.md](env-variable.md) for the current name list.

## Staging and production

1. Deploy through manifests under `config/deploy/doks/`.
2. Keep API, frontend, and worker on the same component boundaries as
 [architecture.md](architecture.md).
3. Open feature pull requests into `stage` first when `origin/stage` exists.
4. Promote `stage` to `main` only after required CI and staging checks pass.
5. Keep `DISSEMINATION_EGRESS_ALLOWLIST` non-empty in every deployed env. An empty
 allowlist denies egress.
6. Staging→prod setup (FR-064 / NFR-028): after stage Deploy, **Staging smoke**
   must probe live connectivity, `GET /api/v1/station-health/eval-benchmark`
   (and invalid-ICAO 400), then run `make test-live-api`, `make test-live-cmo`
   (CMO convert/lint themes against `https://api.staging.tac-to-iwxxm.com`),
   `make test-live-bulletin`, and `make test-live-e2e` (Playwright against
   `https://app.staging.tac-to-iwxxm.com`; report artifact
   `playwright-live-staging-report`). A failure in any of them fails Staging
   smoke, which `scripts/ci/staging_gate.sh` requires for the stage→main
   promote PR (#1804).
   After **prod** Deploy (tag `v*-*-deploy` or dispatch) and on every push to
   `main`, **Production smoke** runs the same live API + CMO + bulletin +
   Playwright suite against `https://api.tac-to-iwxxm.com` /
   `https://app.tac-to-iwxxm.com` (artifact `playwright-live-prod-report`). A
   bare `main` push does not Deploy, so that run smokes the prod release that
   is live at promote time.
   Manual: `LIVE_API_URL=https://api.staging.tac-to-iwxxm.com make test-live-cmo`
   (or prod URL). Offline CMO kit: `make test-cmo-regression`; browser:
   `make test-e2e-cmo`. WMO/golden example parity stays in the required `test`
   job that gates Deploy. Do not treat Staging smoke as a substitute for
   package golden packs.

### Supabase Auth isolation

Staging and production must not share a Supabase Auth project.

| Env | Project ref | Auth URL | DOKS surface |
|-----|-------------|----------|--------------|
| staging | `zvfhtcxjopwuesrozpvu` | `https://zvfhtcxjopwuesrozpvu.supabase.co` | Namespace `metar-iwxxm-staging`; profile `staging.json`; overlay `overlays/staging` |
| prod | `ktvxijislbtgqapllmuk` | `https://ktvxijislbtgqapllmuk.supabase.co` | Namespace `metar-iwxxm`; profile `prod.json`; overlay `overlays/prod` |

Product session data stays on DigitalOcean Postgres (`DATABASE_URL`). Supabase is
Auth URL + keys only. Supabase Sync on branch `stage` already targets the staging
ref; Deploy bake-time Vite Auth secrets must come from the GitHub Environment that
matches the deploy target (`staging` vs `production`).

**Key rotation (staging):** rotate keys in project `zvfhtcxjopwuesrozpvu`, then
update Kubernetes secret `metar-api-secrets` keys `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, optional `SUPABASE_SECRET_KEY` /
`SUPABASE_JWKS_URL`, plus Environment **staging**
`FRONTEND_VITE_SUPABASE_*` bake secrets. Restart API and frontend. Leave
production secrets and project `ktvxijislbtgqapllmuk` unchanged. Full command
examples: [config/deploy/doks/README.md](../config/deploy/doks/README.md).

## Worker ops

1. Run the ingest worker as a DOKS Deployment.
2. Give the worker `DATABASE_URL` and the credentials it needs for ingest.
3. Do not configure the worker to disseminate.
4. Run the live-map evaluation refresh on a schedule of about **15 minutes**
   (staging and prod). The job writes DigitalOcean Postgres live-eval rows;
   the API serves the latest snapshot on `GET /api/v1/live-map/eval`. Do not
   recompute on every browser pan.

## Observability

1. Keep health endpoints mounted on the API.
2. Keep Prometheus rules aligned with `config/deploy/doks/observability/` when present.

## Cutover and migration notes

Historical Render decommission notes and one-time database migration checklists
may remain in local `docs/ops/`. Standing truth for current ops is this contract
plus `config/deploy/doks/` and [env-variable.md](env-variable.md).

## Required outcomes

1. A new developer can start the local stack from the root Makefile.
2. Staging matches the architecture component map.
3. Promote follows stage-first policy.
4. Dissemination egress stays fail-closed without an allowlist.

## Auth redirect hosts

Prefer DigitalOcean Kubernetes Service (DOKS) hosts for live Auth redirect URLs,
including `https://app.tac-to-iwxxm.com/**`. Do not re-add retired Render frontend
hosts.

