# Test plan

> Matrix: [test-plan.csv](test-plan.csv) 
> Journeys: [user-journeys.csv](user-journeys.csv) 
> Last updated: 2026-12-08

The CSV matrix is the source of truth for test-case and coverage rows.
This file defines columns, test tiers, and linkage rules.

## Columns

| Column | Meaning |
|--------|---------|
| `id` | Stable test id or coverage id |
| `title` | Short title |
| `level` | Unit, API, browser, live, coverage, or other |
| `feature` | Related capability name when known |
| `journey_id` | Linked journey id when known |
| `assert` | Assertion summary when extracted |
| `test_path` | File or module path when known |
| `command` | Makefile or CI command when known |
| `gate` | Quality gate label when known |
| `status` | documented, mapped, active, or deprecated |
| `notes` | Extraction notes or extra links |

## Live test tiers

| Tier | Scope | Typical command |
|------|-------|-----------------|
| Local unit and package CI | Libraries and backend without live hosts | `make test-unit` |
| Backend integration | Every `apps/backend/tests` folder except `unit`, `contract`, `live`; a skip fails when `CI` is set (TC-QV-013) | `make test-integration-backend` (job **Test (backend)**) |
| Live API | Health, convert, and validate against a live API | `make test-live-api` |
| Staging→prod live gate | Staging smoke curl + eval-benchmark + live API + bulletin + Playwright (FR-064 / NFR-028 / NFR-023, #1804) | stage Deploy → Staging smoke (`scripts/deploy/staging_smoke.sh` + `make test-live-deploy-mark` + `make test-live-api` + `make test-live-cmo` + `make test-live-bulletin` + `make test-live-e2e`); flaky Playwright tests annotated by `scripts/ci/check_playwright_flaky.py`, report kept 30 days); required by `staging_gate.sh` for stage→main |
| Live deploy mark | Frontend shell serves the commit CI deployed (`<meta name="deploy-mark">` = `github.sha`) | `EXPECTED_DEPLOY_MARK=<sha> make test-live-deploy-mark` (Staging smoke, first live step) |
| Live page URLs | Each page path serves its own document (title, description, canonical, `noindex` on private pages); unknown paths answer HTTP 404; sitemap lists the indexed pages (TC-EV-PAGEURL-003) | `LIVE_FRONTEND_URL=… make test-live-page-urls` (Staging smoke, after the deploy mark) |
| Live evals PR comment | Latest per-host live suite outcomes (passed / failed / skipped / flaky) on every PR | `live-eval-summary-<host>` artifact from Staging smoke, Production smoke, Live Canary (`scripts/ci/live_eval_summary.py`); job **Live evals PR comment** posts `<!-- live-eval-pr-comment -->` via `scripts/ci/format_live_eval_pr_comment.py` |
| Live canary | Scheduled probe of staging and prod between deploys; one `live-canary` issue per host, auto-closed when green | `.github/workflows/live-canary.yml` every 6 h (`make test-live-api` + `test-live-cmo` + `test-live-bulletin` + `test-live-deploy-mark`); not a merge gate |
| Live CMO themes | Representative CMO convert/lint against staging or prod | `LIVE_API_URL=… make test-live-cmo` (Staging smoke; Production smoke after prod Deploy and on push to `main`) |
| CMO regression kit | Offline Caribbean/CMO Python pack (stage/main) | `make test-cmo-regression` (Tester regression + CI/CD bugs) |
| CMO Playwright | Caribbean operator e2e on stage/main | `make test-e2e-cmo` (job **E2E CMO**) |
| Live connectivity | CORS preflight and frontend bundle URLs | `make test-live-connectivity` |
| Live browser | Playwright operator journeys | `make test-live-e2e` (Staging smoke / Production smoke since #1804) |
| Live bulletin | Multi-report bulletin split, convert, and Schematron | `make test-live-bulletin` (Staging smoke / Production smoke since #1804) |
| Full live sequence | Connectivity, then API, then browser, then bulletin | `make test-live` |

## METAR and SPECI handbook quality

Unit coverage for WMO handbook combination emitters lives in:

- `packages/tac-validate/tests/test_wmo_782_metar_speci_quality.py`
- `packages/tac-validate/tests/test_wmo_782_extended_emitters.py`
- `packages/tac-validate/tests/test_wmo_782_permutation_shards.py` (optional local session shards)

See [wmo-782-metar-speci-quality.md](wmo-782-metar-speci-quality.md).

## Quality tooling checks

Rows `TC-QV-001` to `TC-QV-012` in [test-plan.csv](test-plan.csv) cover the quality
tooling suite. Gate label: `quality-tooling`. Requirements: TR-Q05 to TR-Q08 in
[technical-requirements.md](technical-requirements.md).

| Wave | Rows | Checks |
|------|------|--------|
| 1 | `TC-QV-001` to `TC-QV-009` | import-linter, deptry, dependency-cruiser, Knip, oasdiff, Schemathesis report, coverage denominator audit, no whole-file excludes, pytest strict config |
| 2 | `TC-QV-010` to `TC-QV-012` | OSV-Scanner, Gitleaks, actionlint |

All rows have status `documented`. Change a row to `active` when its Make target and CI
job exist. Run `make check-fast` for the local subset.

## Live TAC map

Rows `TC-F37-001` to `TC-F37-022` in [test-plan.csv](test-plan.csv) cover the Live
map page (journey `UJ-087`). `TC-F37-002` keys world zoom on ICAO region.
`TC-F37-017` proves the popup pans once to the centre of the map pane (FR-078).
`TC-F37-018` proves the ICAO region, sub-region, and station zoom thresholds
(FR-079). Unit rows run with `pnpm --filter frontend test`; the Playwright row
runs with `make test-live-e2e`.
`TC-F37-019` proves the open station card survives the refetch after a fly-in
and the 60 s refresh, with no second pan and no zoom change (BUG-2026-12-08).
`TC-F37-020` to `TC-F37-022` prove the Stations-in-view table (rows and Find),
the row click that opens the dense station card, and the Health overlay toggle
that shows the Grade column and colours chips by grade (FR-080).

## Station health

Rows `TC-SH-001` to `TC-SH-020` in [test-plan.csv](test-plan.csv) cover the
Station health page and API (journey `UJ-096`). `TC-SH-016` to `TC-SH-018` are
browser and unit rows for the station search, the station panel with grade tiles
and sparkline, and the stat tiles (`apps/e2e/f39-station-health.e2e.spec.ts`).
`TC-SH-019` proves the list `icao` / `q` filters and the typeahead route.
`TC-SH-020` proves the series route (metric, window, bucket, point cap) and the
detail window fields (FR-081). Backend rows run with
`uv run pytest apps/backend/tests/unit -k station_health`.

## Rules

1. New tests that prove a journey must update both CSVs in the same change set.
2. Prefer concrete paths in `test_path` over prose descriptions.
3. Coverage rows summarize journey-to-test maps. Prefer executable test rows for
 cases that run in CI.
4. Full legacy narrative may exist under local `docs/local-feeders/`.
5. Some extracted rows still have empty assert or path cells. Treat those as
 open backfill work in [issues.csv](issues.csv).

## Coverage metrics

CI enforces **100%** line+branch coverage on the inventoried Python, Vitest, and
`scripts/` surfaces (`fail_under = 100`). Standing gate docs:
TC-EV080-009 and (local architecture decision copy when present).

