# API Contract

> **Project**: TAC to IWXXM
> **Last updated**: 2026-12-28
> **Delta**: Monorepo auth in API auth. general TAC conversion tac2iwxxm. operator workbench operator API. validation performance msgspec HTTP.
> METAR and SPECI quality bar registry codes. TAF and SPECI quality bar TAF/SPECI quality. public operator app Amended public convert + optional
> Auth. platform independence/hybrid operator sessions Auth-only Supabase + DO Postgres work-sessions

## How to read this document

This file is the **HTTP API** corpus. It records request and
response shapes, auth rules, and known quirks for the backend in `apps/backend`.

| Source                                                                                | Authority                                                          |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Committed [api/openapi.json](api/openapi.json) / [api/openapi.yaml](api/openapi.yaml) | Machine-readable contract (refresh with `make openapi-refresh`)    |
| Live OpenAPI `GET {API}/openapi.json`                                                 | Which routes are mounted in that environment                       |
| This document                                                                         | Contracts, field tables, and migration notes                       |
| When they disagree                                                                    | Prefer OpenAPI, then a decision interview before you patch callers |

**Auth model (NFR-007 / FR-048 / hybrid operator sessions):** Convert, lint, validate,
and decode stay **public without user JWT** but **require** an API key header
`X-API-Key` (issuable to anyone; hashed in DO Postgres). Rate limits apply **per
key + IP**, with a separate count for each path under `/api/` (default 120 per minute,
`RATE_LIMIT_PUBLIC_PER_MIN`). A request that also has a valid login token (`Authorization:
Bearer`) counts **per user** instead, with 1000 per minute for each path
(`RATE_LIMIT_SIGNED_IN_PER_MIN`); a token that is expired or not valid gives the public limit
and no error. `GET /health` has no limit. Body-size and related abuse
controls remain. A JWT is required only
for `/api/v1/work-sessions*` (long-term storage). Guests use IndexedDB. Logged-in
users use DigitalOcean Postgres sessions. `/admin/*` remains **gone** (404).
The frontend uses one API base for `/api/v1/*` and may send a server-configured
demo API key from `/config.json` (A-007). Operator login/register uses Supabase
Auth in the browser (`@supabase/supabase-js`); the API verifies JWTs via JWKS in
`packages/auth` for work-sessions only. Exemptions: `GET /health`, metrics/OpenAPI
docs, and `POST /api/v1/api-keys` (public issue; IP rate-limited).

Sections below start with **Base URLs**, then **Services**, then per-endpoint
tables. Code samples and JSON schemas in those sections are normative. do not
rewrite them casually.

## Base URLs

| Environment    | Frontend                               | API                                    |
| -------------- | -------------------------------------- | -------------------------------------- |
| Local dev      | `http://localhost:18000`               | `http://localhost:18001`               |
| DOKS (prod)    | `https://app.tac-to-iwxxm.com`         | `https://api.tac-to-iwxxm.com`         |
| DOKS (staging) | `https://app.staging.tac-to-iwxxm.com` | `https://api.staging.tac-to-iwxxm.com` |

## Services

| Service        | Pre-migration      | Post-migration                                         |                                             |
| -------------- | ------------------ | ------------------------------------------------------ | ------------------------------------------- |
| Conversion API | backend:8001       | apps/backend                                           | API key + abuse controls (NFR-007)          |
| Auth           | auth:8003          | FE `@supabase/supabase-js` + BE JWKS (`packages/auth`) | **Auth-only Supabase** (no `/auth/*` proxy) |
| Frontend       | frontend:5173/8000 | apps/frontend                                          | Optional login + guest notice               |
| Worker         | —                  | apps/worker                                            | `DATABASE_URL` → DO Postgres                |

## Endpoints

### Serialization boundary

`/convert`, `/lint-tac`, `/decode-tac`, `/validate`, `/lint-issue-catalog` and
`/code-name-dictionary` write their answers with **msgspec**. Their **pydantic** models give
the OpenAPI schema. Every other route uses pydantic for both. Requests are checked with
pydantic on every route.

### Rules for every request (FR-105 / D-038)

- The body is JSON. Only `POST /convert` also takes files, as `multipart/form-data`.
- An input that the route does not have gets **422** `unknown_input`, and the message names
  it. This holds for body fields and for query inputs.
- An error answer has one shape on every route: `code`, `message` and, if known, `hint`.
  See [Error format](#error-format).

### Health

```
GET /health
```

**Response**:

```json
{
  "status": "healthy",
  "version": "0.1.0",
  "tac2iwxxm_available": true,
  "schematron_available": true
}
```

`schematron_available` is true when a Schematron check can run, on Saxon (every
rule) or on the Rust fallback (some rules reported as not evaluated). `status` is
`healthy` only with Saxon. With `REQUIRE_NATIVE_VALIDATOR=1` a missing Saxon
engine answers 503. [Corpus: env]

**Breaking (general TAC conversion cutover)**: `gifts_available` removed; clients must use `tac2iwxxm_available`.

### API keys (NFR-007)

```
POST /api/v1/api-keys
```

**Auth**: None (public issue; IP rate-limited). Creates a key issuable to anyone.
Stores **hash only** in DO Postgres. Response returns plaintext **once**.

**Request** (JSON, optional):

| Field | Required | Description |
|-------|----------|-------------|
| `label` | no | Short label (max 128 chars) |

**Response** `201`:

```json
{
  "id": "uuid",
  "prefix": "t2i_ab12",
  "api_key": "t2i_…plaintext…",
  "label": "",
  "created_at": "2026-11-27T00:00:00Z"
}
```

Missing/invalid `X-API-Key` on protected `/api/v1/*` routes → **401**
`api_key_required` / `invalid_api_key`. Rate limit exceeded → **429** `too_many_requests`.

Header: `X-API-Key: <plaintext>`. CORS allow-list includes `X-API-Key`.

Demo key: server env `DEMO_API_KEY` (and FE `/config.json` `api.demoApiKey`) for
operator UI without minting (A-007).

### JSON text with a NUL character

Any request whose path or query string holds the NUL character (`%00`), and
any `POST`, `PUT` or `PATCH` with a JSON body whose strings or keys hold it
(`\u0000`), gets **422** before the route runs. Postgres cannot store NUL in
text. Other bodies pass through unchanged.

### Removed routes (FR-102 / D-037)

On 2026-12-28 these 99 operations were removed: 78 that nothing called, the 18 of
dissemination and WIS2 setup, which are out of the product for now, and the 3 that the JSON
API (FR-105) made unnecessary. They answer
**404** (or **405** where another method stays on the same path). There is no replacement route unless the table names one.

| Removed | Use instead |
|---------|-------------|
| `POST /convert-bulletin` | `POST /convert`; it finds the bulletin heading in the text |
| `GET /rule-catalogs` | `GET /lint-issue-catalog` |
| `GET /selection-options` | |
| `POST /convert-zip` | `POST /convert` with several files; the app builds the ZIP |
| `POST /ingest-collect` (always answered 501), `POST /ingest/mass` | `POST /convert` |
| `/validation/layers`, `/validation/validate`, `/validation/validate-multi` | `POST /validate` |
| `GET /schema-status` | `GET /versions` |
| `/translation/*` (health, centre info, airport region, statistics) | |
| `GET /stations/{icao}` | |
| `/profiles/*` (catalog, presets, overlays, rule packs, templates, conversion templates, library assets) | |
| `/exchange-admin/*` | |
| `/eval/jobs*` | `GET /live-map/eval` |
| `/quality-metrics*` | `apps/backend/data/quality_metrics/`, checked in CI (FR-072) |
| `/privacy/*` (consent, usage events, error reports, export, delete) | |
| `GET /work-sessions/{session_id}` | `GET /work-sessions` |
| `POST /live-map/eval/refresh`, `/live-map/providers/status`, `/live-map/stations/*`, `/live-map/metar/flight-categories` | |
| `/dissemination/*` (contacts, drafts, heading, station defaults, status) | |
| `/wis2-setup` | |
| `/station-health/stations`, `/station-health/metrics`, `/station-health/{icao}`, `/station-health/{icao}/series`, `GET /station-health/schedules/{icao}` | `/station-health/overview` |

Paths are under `/api/v1`. The `client_id` query input of `DELETE /account` went with them.
The inputs removed from the other routes are in [Removed inputs](#removed-inputs).

### Account deletion (TR-18)

```
DELETE /api/v1/account
```

**Auth**: `Authorization: Bearer <access token>` (401 without it). Deletes the
caller's `tac_work_sessions` rows and the Auth user (Supabase Admin API). The row deletes and the
Admin API call share one transaction: when the Admin API refuses, the rows stay.

| Status | Body |
|--------|------|
| 200 | `{"deleted": true, "deleted_work_sessions": n}` |
| 401 | missing or invalid token |
| 502 | `auth_delete_failed` (nothing deleted) |
| 503 | `account_deletion_unavailable` (Supabase URL, server secret key, or database missing) |

Rate limit: 10 per minute per key and IP.

### Authentication (hybrid operator sessions — FE-direct)

Operator login, register, email confirm, logout, and password reset run in the
browser against Supabase Auth (`@supabase/supabase-js`). The API does **not**
mount `/auth/*` proxy routes.

The backend verifies access tokens with JWKS (`packages/auth`) for
`/api/v1/work-sessions*` only. Convert/lint/validate/decode stay public without
JWT but require **`X-API-Key`** (NFR-007). Use **`GET /health`** for liveness
(no API key).

**ingest worker**: Worker uses machine/`DATABASE_URL` credentials **off** the
operator Auth path.

### Admin , Removed

```
GET /admin/settings
POST /admin/settings
GET /admin/all-users
GET /admin/stats
POST /admin/toggle-admin
GET /admin/work-sessions
```

**Status**: **Removed** from product surface. Prefer **HTTP 404** (or equivalent not-found) for these
paths. No `is_admin` caller requirement for routine product APIs. `SUPABASE_SECRET_KEY` remains
Auth Admin / bootstrap scripts only. Operator credentials are **BYO** via deploy env.

---

### Conversion

```
POST /api/v1/convert
```

Converts one report, several reports, a bulletin with its heading, or files.

**Auth**: `X-API-Key` (NFR-007); no user JWT.

**Request** (JSON):

| Input | Required | Default | Meaning |
|---|---|---|---|
| `tac` | yes | | TAC text |
| `product` | yes | | `metar`, `speci`, `taf`, `sigmet`, `airmet`, `vaa`, `tca`, `swxa` or `vona` |
| `iwxxm_version` | no | `2025-2` | `2025-2` or `2023-1` |
| `heading` | no | the heading in `tac` | WMO bulletin heading, for example `SAUS31 KZNY 281200`. It replaces the heading in the text |
| `date` | no | today (UTC) | Date of the report, `YYYY-MM-DD`. TAC gives only the day of the month |
| `keep_remarks` | no | `false` | `true` keeps the text from `RMK` in the IWXXM file as one XML comment before the last end tag. The issue is then `REMARKS_RETAINED` and not `REMARKS_EXCLUDED`. IWXXM has no element for these remarks, so a program that reads the data does not see them |

**Request with files** (`multipart/form-data`): one or more `files` in place of `tac`, and the
same other inputs. A file can be compressed with gzip.

```bash
curl https://api.tac-to-iwxxm.com/api/v1/convert \
  -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"tac": "METAR KJFK 281651Z 18012KT 10SM FEW040 15/07 A3005=", "product": "metar"}'
```

**Response** (200):

```json
{
  "ok": true,
  "reports": [
    {
      "ok": true,
      "tac": "METAR KJFK 281651Z 18012KT 10SM FEW040 15/07 A3005=",
      "iwxxm": "<?xml version=\"1.0\" encoding=\"UTF-8\"?><iwxxm:METAR ...",
      "complete": true,
      "stopped_at": null,
      "issues": []
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `ok` (top) | True when every report is ok |
| `reports[].ok` | True when the report is converted and has no error |
| `reports[].tac` | Text of the report. Issue positions count from its start |
| `reports[].iwxxm` | IWXXM document, or `null` when none could be written |
| `reports[].complete` | True when each part of the TAC is in the IWXXM |
| `reports[].stopped_at` | Group of the first error (FR-085): `code`, `message`, `group_index`, `group_count`, `group_role`, `token`, `start`, `end`, `fix_hint`, `unchecked_groups`. `null` without an error |
| `reports[].issues[]` | See [Issues](#issues) |

**How the text is split into reports**

- METAR and SPECI: one report per line. TAF: continuation lines are joined. A line that has only
  a heading is not a report.
- SIGMET, AIRMET, VAA, TCA, SWXA and VONA: the text is one report with its line breaks, unless it
  is a bulletin with several reports that end with `=`.
- A bulletin heading applies to every report after it. `CCA` in the heading gives
  `reportStatus="CORRECTION"`, `AAA` gives `"AMENDMENT"`.
- One request can hold at most 100 reports.

**When a report cannot be converted** the answer is still 200. That report has `ok: false`, its
issues and `stopped_at`; the other reports are converted. A product-shaped report that fails can
still carry an IWXXM document with `translationFailedTAC` (see
[domain-contract.md](domain-contract.md)).

`iwxxm` holds one report, not the COLLECT envelope of a bulletin.

**Time of each step.** The answer has a `Server-Timing` header with the milliseconds of each step,
in this order: `split`, `lint`, `checks`, `convert`, `statistics`, `webhooks`, `station_health`.
A step that did not run is absent. The times of several reports are added together. A slow answer
with short steps waited before the conversion started, or in the network. `GET /metrics` of each API
copy has the same steps in `conversion_step_duration_seconds`.

**Errors of this route**

| Status | `code` | When |
|---|---|---|
| 422 | `missing_input` | No `tac` and no file, or no `product` |
| 422 | `unknown_input` | An input that the route does not have |
| 422 | `invalid_input` | A value that is not allowed |
| 422 | `not_tac` | The text is XML; send IWXXM to `/validate` |
| 422 | `invalid_heading` | The heading is not valid, or is of another product |
| 422 | `empty_bulletin` | There is no report after the heading |
| 422 | `too_many_reports` | More than 100 reports |
| 400 | `unreadable_file` | A file that is not text, or a gzip file that is cut or damaged |
| 400 | `bad_request` | A multipart form that is not valid |
| 415 | `unsupported_media_type` | The body is not JSON or form data |

### Issues

`/convert`, `/lint-tac` and `/validate` give issues in one shape:

| Field | Meaning |
|---|---|
| `code` | Rule code. `GET /lint-issue-catalog` has every code with its meaning |
| `severity` | `error`, `warning` or `info`. Only an error makes `ok` false |
| `message` | What is wrong, in plain words |
| `hint` | How to fix it, or `null` |
| `step` | Step that found it |
| `start`, `end` | Position in the text, counted in characters from 0, or `null` |

### TAC lint

```
POST /api/v1/lint-tac
```

Checks TAC text without converting it. Wrapper of `packages/tac-validate`.

**Auth**: `X-API-Key`. **Request** (JSON): `tac` and `product`, both required.
**Response** (200): `{"ok": true, "issues": []}`. `ok` is false when there is an error.
A missing `=` at the end is an `info`.

- For one report, the answer also has the issues that a conversion would give: text that the
  converter cannot read, and text that it leaves out. The check is not a conversion. It adds nothing
  to the conversion log or to Station health, and it calls no webhook.
- A value that cannot be true is an `error`, for example a wind direction of 370 degrees. A value
  that is possible but unusual is a `warning`. `start` and `end` cover only the value.
- A hazard, cause, status, effect, area or colour that is not in its WMO list is a `warning` with
  the code `VALUE_NOT_LISTED`. The text stays as typed.

### Code name dictionary

```
GET /api/v1/code-name-dictionary
```

**Purpose**: Tagged Decoding glossary export for the operator **Code names** shell tab
Source of truth is `packages/tac-decoding`
(glossary + catalog meta). **Read-only**. Deepens live decode / Decoding catalog surfaces;
does not invent a new product capability id.

**Auth**: **None** (public). The route has no inputs; the page filters the list.

**Response** (msgspec): `{ "items": [ … ], "facets": { "products": [], "countries": [], "wmo_amendments": [] } }`.

Item keys: `id`, `code`, `meaning`, `products` (string[]), `countries` (string[]),
`wmo_amendment` (string \| null). Facets are computed from the full dictionary (not the
filtered subset). Operator-facing strings only — no planning ids.

### Lint issue catalog

```
GET /api/v1/lint-issue-catalog
```

Every rule code that an answer can hold, for TAC and for IWXXM, with its meaning.

**Auth**: **None** (public). The route has no inputs; the page filters the list.

**Response** (200): `{"issues": [ ... ]}`. Fields of a row:

| Field | Meaning |
|---|---|
| `code`, `severity`, `message_template` | Code, default severity, and what the rule means |
| `product`, `tags`, `issue_type` | What the rule is about. `issue_type` is `presence`, `structure`, `content`, `consistency`, `iwxxm_schema` or `other` |
| `family` | `lint` (TAC) or `iwxxm` |
| `source_id`, `source_name`, `source_url`, `source_attribution`, `source_locator`, `source_access` | The standard that the rule comes from. Citations only, no text of a paid standard. `source_access` is `public`, `paywall`, `login` or `semantic_only` |
| `source_type`, `status`, `semantic_identifier`, `last_verified`, `replacement_url` | State of the source link |
| `example_pass`, `example_pass_why`, `example_fail`, `example_fail_why` | Checked examples from `config/rules/rule_examples.json`, or `null`. A unit test runs the linter on each pair |

### Rule hits

```
GET /api/v1/rule-hits
```

**Auth**: Bearer JWT. `{"hits": {CODE: n}, "sessions_scanned": m}`: in the caller's work
sessions that are not in the trash, each code counts once per session. **401** without a valid
token, **503** `rule_hits_unavailable` when the database is down.

### Decode TAC

```
POST /api/v1/decode-tac
```

Explains each group of a report in plain words.

**Auth**: `X-API-Key`. **Request** (JSON): `tac` and `product`, both required.

**Response** (200):

```json
{
  "segments": [
    {
      "start": 0,
      "end": 5,
      "code": "METAR",
      "explanation": "Report type (routine meteorological aerodrome report)",
      "iwxxm_element": "METAR",
      "iwxxm_fragment": "<iwxxm:METAR reportStatus=\"NORMAL\" ..."
    }
  ],
  "residuals": [{ "start": 80, "end": 95, "text": "..." }],
  "summary": "Report type (routine meteorological aerodrome report); Station KJFK; Observation time on day 28 at 16:51 UTC; Surface wind from 180° at 12 kt."
}
```

- `explanation` holds the decoded value, not only the name of the group.
- `iwxxm_element` is the IWXXM element that holds the group and `iwxxm_fragment` an excerpt of it.
  Both are `null` when the converter writes none.
- `residuals` is the text that could not be decoded. The summary then ends with "Not decoded: ...".

### Validation

```
POST /api/v1/validate
```

Checks an IWXXM document. Wrapper of `packages/iwxxm-validate`.

**Auth**: `X-API-Key`. **Request** (JSON): `iwxxm` (required, XML text) and `iwxxm_version`
(`2025-2` by default, or `2023-1`).

**Response** (200):

```json
{
  "ok": true,
  "steps": {
    "xml": "passed",
    "xsd": "passed",
    "schematron": "passed",
    "references": "passed",
    "codes": "passed"
  },
  "issues": [],
  "values": [{ "value": "12 kt", "explanation": "Mean wind speed" }]
}
```

| Step | Checks |
|---|---|
| `xml` | The text is well-formed XML |
| `xsd` | IWXXM schema |
| `schematron` | IWXXM business rules |
| `references` | Links inside the document |
| `codes` | WMO code lists |

A step is `passed`, `failed` or `skipped`. `values` holds the main values of the document in plain
words. TAC sent to this route is an `xml` failure.

### Supported IWXXM versions

```
GET /api/v1/versions
```

`default_version` and `supported_versions` (`version`, `name`, `release_date`): 2025-2 and 2023-1.

### Removed inputs

These inputs of the old form API are gone. A request that has one gets 422 `unknown_input`.

| Old input | Now |
|---|---|
| `manual_text` | `tac` (or `iwxxm` on `/validate`) |
| `bulletin_date` | `date` |
| `ahl`, `bulletin_id`, `issuing_center` | `heading` |
| `product=iwxxm` | `POST /validate` |
| `iwxxm_version` `3.0` and `2021-2` | `2025-2` or `2023-1` |
| `profile`, `semantic_profile`, `exchange_profile`, `*_library_id`, `extensions`, `report_variant` | None. The API writes and checks ICAO only |
| `include_national_remarks`, `propagate_residuals_to_remarks` | `keep_remarks`. Without it, remarks are left out, with issue `REMARKS_EXCLUDED` |
| `lint`, `preview`, `stop_on_error`, `strict*`, `validate_output`, `validation_level`, `layers` | None. `/convert` always lints and always answers for every report; use `/validate` for the full check |
| `include_nil_reasons`, `log_level`, `icao`, `include_iwxxm` | None. Nil reasons and IWXXM elements are always given |
| Filters of `/lint-issue-catalog` and `/code-name-dictionary` | None. The lists are short; filter in the client |

Fields of the old answers: `results[].content` is `reports[].iwxxm`, `results[].tac_input` is
`reports[].tac`, `failed_spans` is `reports[].issues[]`, and `successful`, `failed` and
`total_processed` are the counts of `reports[]`. The code `OUTPUT_VALIDATION_WARNING` is replaced
by the code of each failed check.

### Work sessions (work history+operator workbench+hybrid operator sessions , **restored HTTP**. hybrid storage ,)

**Status**: Server CRUD on `tac_work_sessions` is **restored** for **logged-in** operators
(JWT required). Storage host = **DigitalOcean Postgres** (`DATABASE_URL`). Guests continue to
use IndexedDB only (no server calls while logged out). On login, client **auto-uploads** eligible
local drafts (=2).

```
GET /api/v1/work-sessions
POST /api/v1/work-sessions
PATCH /api/v1/work-sessions/{id}
DELETE /api/v1/work-sessions/{id}
POST /api/v1/work-sessions/{id}/restore
DELETE /api/v1/work-sessions/trash
GET /api/v1/work-sessions/export
POST /api/v1/work-sessions/import
```

**Trash (FR-089)**: `DELETE /{id}` moves a session to the trash (`deleted_at`). Every session
response also carries `trashed_at` (same instant as `deleted_at`) and `purge_after`
(`deleted_at` + 30 days). A daily job in the API deletes sessions trashed more than 30 days ago
for every operator (`WORK_SESSION_TRASH_PURGE_INTERVAL_SEC`, default 86400, `0` turns it off).
`DELETE /trash` deletes the operator's trashed sessions now and answers `{"purged": n}`.

**Export and import (FR-088)**: one JSON format for guests and signed-in operators, the one the
browser store writes: `{"schema": "tac-work-sessions-export-v1", "exported_at": "...",
"sessions": [...]}`. `GET /export` returns every session of the operator, trash included, newest
first. `POST /import` (JSON body) adds the sessions as new sessions of the operator (ids and owners
in the file are ignored; `wip` is stored as `draft`; titles are cleaned) and answers
`{"imported": n}`. Not JSON, another `schema`, a bad session or more than 500 sessions: **422**
with a plain `message`. Body over 5 MB: **413** (checked from `Content-Length` and while reading). The global request-body cap (`MAX_REQUEST_BODY_BYTES`, 2 MB) is raised to 5 MB for this one route.
These three routes are registered before `/{id}` so they are not read as session ids.


**Auth**: Bearer JWT (Supabase Auth). Owner isolation by Auth `user_id`. Exact list/query/body
shapes finalize in 04 (historical shapes are the starting point).

**Title**: Plain-text only. Create/update strips HTML markup from `title` on write (defense in
depth. UI still renders titles as text nodes). Operators should not rely on stored HTML.

**Admin work-sessions list**: Remains removed (`GET /admin/work-sessions`).

**Guest users**: Convert/validate/lint/decode/preview without login. history local

- persistent loss-of-progress notice.

### Beta pages (Live feed, Station health additions)

[Corpus: fr FR-090 to FR-095] Beta. All routes are under `/api/v1`. Writes and per-operator data need a Bearer token (401 without one); one operator's rows are never visible to another (404, so ids do not leak). Request bodies reject unknown keys (422) and bodies over the stated size (413).

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/live-feed` | public | Reports of the latest 15-minute live-map evaluation (aerodrome reports only, newest first, at most 500): result, warning count, lateness against the Station health timeliness rules, `computed_at`, `age_seconds`, `stale`. Query `q`, `product`, `result` (err, warn, late, ok), `station`, `limit` 1–200, `offset` 0–500. |
| GET | `/station-health/overview` | public | Per-station "met WMO standards" verdict at the configured target, the nine metrics, converter figures, summary, needs-action list. Query `window` (6h, 1d, 30d, 90d) or `from`/`to` (within the 90 days kept), `product`, `limit`. |
| GET | `/station-health/audit-report` | public | CSV or PDF audit report (`window` 30d, 90d, 365d; `measures`; `include`). Formula-leading CSV cells are escaped. |
| GET, PATCH, DELETE | `/station-health/schedules` (GET), `/station-health/schedules/{icao}` (PATCH, DELETE) | GET public; writes need sign-in | Expected METAR interval, operating hours and TAF validity per station. Shared station settings; only the last writer can delete. Body limit 4 KB. |
| GET, POST, PATCH | `/station-health/incidents[/{id}]` | GET public; writes need sign-in | Incident log for below-target metrics. Query `status`. Only the opener can edit, close or reopen. Body limit 16 KB. |

Config values the owner must confirm: `config/station-health/verdict.json` (target, CMO member list, CMO criteria, Schematron in monitoring).

## CORS

| Header                         | Value                                   |
| ------------------------------ | --------------------------------------- |
| `Access-Control-Allow-Origin`  | Origins from `config.*.api.corsOrigins` |
| `Access-Control-Allow-Methods` | GET, POST, PATCH, DELETE, OPTIONS       |
| `Access-Control-Allow-Headers` | Content-Type, Authorization, X-API-Key  |

Preflight: `OPTIONS` on `/api/v1/*` and `/auth/*`.

Frontend and API may be different origins on DOKS. configure `corsOrigins` accordingly. H4–H5
**required** this cycle after Auth + URL changes.

## Dissemination — removed

No route sends, publishes or prepares a bulletin. `/api/v1/dissemination/*` and
`/api/v1/wis2-setup` answer 404 (FR-052 to FR-056, FR-096, FR-097, FR-102). Which channel
carries IWXXM is in [dissemination-posture.md](dissemination-posture.md).

## Error format

```json
{
  "code": "unknown_input",
  "message": "Unknown input: manual_text",
  "hint": "The API reference lists the inputs of each route."
}
```

Every route uses this shape for every error. `hint` can be absent. Other codes that any route can
give: 401 `unauthorized`, 404 `not_found`, 405 `method_not_allowed`, 413 `request_entity_too_large`,
429 `too_many_requests`. A converter crash is **5xx**.

### Operator-facing OpenAPI and error copy

Public OpenAPI (path/operation summaries, parameter and schema `description` fields that
feed `/docs` / Redoc) and client-facing error messages MUST describe controls and
failures in plain operator language. They MUST NOT cite internal engineering documents or
planning IDs, architecture decision numbers, session numbers, paths under `docs/sessions/`, `docs/product-requirements`, or journey, test-case, or GitHub issue numbers used as planning vocabulary.

Developer source comments, test names/docstrings, and standing `docs/` may still cite
internal design notes. Automated guards in the OpenAPI and frontend copy tests enforce this rule.

## Frontend Integration

Runtime config via `GET /config.json` (copied from `config/deploy/profiles/prod.json` at deploy. publishable
Auth key injected from `SUPABASE_PUBLISHABLE_KEY`).

| Config field                      | Purpose                                                |
| --------------------------------- | ------------------------------------------------------ |
| `api.baseUrl`                     | API base (`/api/v1` **and** `/auth` , **no** `/admin`) |
| `supabase.url` / `publishableKey` | Optional Auth bootstrap for login UX                   |

**public operator app Amended / hybrid operator sessions**: FE may show login for long-term storage. convert works without Auth.
Guest history remains IndexedDB. logged-in history uses work-sessions APIs.

**Deprecated**: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY`,
`VITE_APP_URL`; prefer runtime `/config.json`.

## live TAC map live map ,

Public. No JWT. The browser calls this route only. Convert and validate bodies are unchanged.

```
GET /api/v1/live-map?west=&south=&east=&north=&products=
```

| Query                            | Rule                                                                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `west`, `south`, `east`, `north` | Degrees. West left of east. South below north. Outside −180..180 or −90..90 is 400                                                                                                                                                    |
| `products`                       | Comma-separated product ids. Default is every geographically located product: `metar,speci,taf,airmet,gairmet,sigmet,vaa,tca,vona`. Unknown token is 400. Family names are not a query parameter. Space weather is not a product here |

**Response**:

```json
{
  "places": [
    {
      "place_key": "KJFK",
      "product": "metar",
      "latitude": 40.64,
      "longitude": -73.78,
      "geometry": { "kind": "point" },
      "reports": [
        {
          "observed_at": "2026-10-03T21:00:00Z",
          "tac": "METAR KJFK ...="
        }
      ]
    }
  ],
  "space_weather": []
}
```

- `reports` has at most three items from the last **24 hours** (UTC now). The newest is first. Each item on this route is `observed_at` and `tac`. Optional `valid_from` / `valid_to` (ISO UTC) may be present when the cache row carries them. The browser Active reports filter uses those stamps when present, else parses validity from TAC. Start is inclusive; end is exclusive. Missing or bad validity excludes the report when the filter is on. Stored IWXXM and issue notes stay in the cache and stay off this list.
- `product` is one id: `metar`, `speci`, `taf`, `airmet`, `gairmet`, `sigmet`, `vaa`, `tca`, or `vona`.
- `geometry.kind` is `point`, `polygon`, `line`, or `circle`. A polygon or line includes `coordinates`. A circle includes `radius_m`.
- `space_weather` is the list of current products with no surface location. Those rows are never in `places`.

**Amend **: `gairmet` joins the allowed set and the default. Rows from the G-AIRMET feed use that id. A domestic row whose text is a SIGMET stays `sigmet`. The page groups ids under Observations, Forecasts, Hazards, and Advisories. Those group names are not query parameters. Hazards includes `airmet`, `gairmet`, and `sigmet`. Country, region, issue time, and hazard phenomenon are chosen in the browser from the places already returned. They are not query parameters.

**Amend **: Every `observed_at` on this route is within the last 24 hours of UTC now. Places with no remaining in-window reports are omitted. Query parameters are unchanged. Client-only presets (1h / 3h / 6h / 12h / full) further narrow the loaded view and are not query parameters.

The route reads the cache. It does not call a vendor during the request.

**Amend (live evaluation / FR-045):** G-AIRMET is not a live-map product after the
ICAO ship gate. Default `products` omit `gairmet`.

## Live map evaluation snapshot

Public read of the latest live-map evaluation snapshot. Writers are the scheduled
refresh job only (about every 15 minutes on staging and prod). Browser pans do
not trigger recompute. Rows live in DigitalOcean Postgres.

**Auth**: None (public), same as `GET /api/v1/live-map`.

```
GET /api/v1/live-map/eval
```

**Purpose**: Return aggregate evaluation for reports currently in the live-map
cache product set (all geographically located products the map may show).

**Response** (minimum fields):

```json
{
  "computed_at": "2026-11-24T20:00:00Z",
  "window_hours": 24,
  "products": ["metar", "speci", "taf", "airmet", "sigmet", "vaa", "tca", "vona"],
  "partial_decode_count": 0,
  "lint_count": 0,
  "top_lint_codes": [{"code": "MISSING_VIS", "count": 0}],
  "convert_failure_count": 0,
  "iwxxm_validation": {"pass": 0, "fail": 0, "skip": 0},
  "failure_locations": [
    {"place_key": "KJFK", "product": "metar", "stage": "lint", "code": "MISSING_VIS"}
  ]
}
```

- `computed_at` is the cron snapshot time (UTC).
- Empty cache → zeros and empty lists; HTTP 200.

## Live check (open aviation feeds)

Public. No JWT. The browser must not call provider hosts; this route mediates egress.

```
GET /api/v1/live-check?icao=&product=&provider=
```

| Query | Rule |
|-------|------|
| `icao` | Four-letter ICAO code |
| `product` | `METAR` (default) or `TAF`. `knmi` accepts `METAR` only |
| `provider` | Allowlisted feed id: `noaa`, `met_no`, or `knmi` (default `noaa`). Other values are 400 |

**Response** (JSON): `icao`, `product`, `provider`, `profile` (`iwxxm_us` for `K*`, `ca_eccc` for `CY*`, else `annex3`), `source_tac`, `our_iwxxm`, `provider_iwxxm` (when the feed returned a pair), `attribution`, `cached`, `convert_ok`, `convert_issues`.

Egress hosts are fixed (`aviationweather.gov`, `api.met.no`, `api.dataplatform.knmi.nl`, plus validated KNMI download hosts). Callers never supply a URL. `KNMI_OPEN_DATA_API_KEY` stays server-side. Short cache and per-provider pacing stay inside published feed limits. Live network checks remain on `make test-live-feeds`, not pull-request CI.

### Station health (public aggregates)

Public read API for the operator **Station health** tab. Serves station
availability and quality grades from product Postgres. Writers are the ingest
and convert pipelines only. There is no public write route.

**Auth**: **None** (public), same as convert / live-map.

```
GET /api/v1/station-health
```

**Purpose**: List stations with overall grades for one time window.

**Query** (optional):

| Param     | Required | Description                                                                 |
| --------- | -------- | --------------------------------------------------------------------------- |
| `window`  | no       | `6h` (default), `1d`, `30d`, or `90d` (3 months)                           |
| `product` | no       | Filter to one product (`metar`, `speci`, `taf`, …)                         |
| `grade`   | no       | Filter to one letter (`A`–`F`)                                             |
| `region`  | no       | WMO Regional Association: `I`–`VI`, or `unknown`                           |
| `icao`    | no       | Comma-separated list, max 50 entries. Each entry is 2–4 chars `[A-Z0-9]` (case-insensitive, normalised to upper case), optionally followed by `*` for a prefix match (`MK*`). Invalid → **400** `{"detail": "..."}` (same style as the invalid-window error). |
| `q`       | no       | 1–32 chars after trim; case-insensitive; matches an ICAO prefix or a name substring. Empty after trim or too long → **400**. |
| `limit`   | no       | Max rows (default 100; max 500 without `region`, `icao`, or `q`; max 5000 with any of them) |

`icao` and `q` filter the station registry **before** grading. The Postgres store
pushes the filter into the registry SQL `WHERE` clause. The Live map Health
overlay calls this route with `window=6h`, `icao=<visible ICAOs>` in chunks of
50, and `limit=5000` (FR-080). The Station health search box sends `icao` when
the text reads as an ICAO list (comma, `*`, or 2–4 char tokens) and `q`
otherwise (FR-081).

**Response** (minimum fields):

```json
{
  "window": "6h",
  "computed_at": "2026-11-13T12:00:00Z",
  "stations": [
    {
      "icao": "KJFK",
      "name": "John F Kennedy International",
      "wmo_region": "IV",
      "overall_grade": "B",
      "overall_score": 84.5,
      "products": [
        {
          "product": "metar",
          "grade": "B",
          "availability_score": 83.3,
          "actual_count": 5,
          "expected_count": 6,
          "solidus_rate": 0.02,
          "missing_digit_rate": 0.0,
          "lint_error_count": 0
        }
      ],
      "maintenance_tag_counts": { "$": 1 },
      "file_format_counts": { "tac": 5 },
      "issue_code_counts": { "INVALID_WIND": 2 },
      "centennial_metrics": [
        {
          "id": "centennial_continuity",
          "label": "Observing continuity",
          "status": "available",
          "score": 83.3,
          "detail": "Availability 83.3% is below the 90% continuity proxy."
        }
      ]
    }
  ],
  "summary": {
    "station_count": 1,
    "grade_counts": { "A": 0, "B": 1, "C": 0, "D": 0, "F": 0 }
  }
}
```

```
GET /api/v1/station-health/eval-benchmark
```

**Purpose** (FR-047 / FR-072): Station health **eval benchmark** surface over the
latest FR-045 live-map evaluation snapshot. Reuses the same store as
`GET /api/v1/live-map/eval` (no second compute). Public read; no write route.

**Query** (optional):

| Param  | Required | Description |
| ------ | -------- | ----------- |
| `icao` | no       | Four-letter ICAO; keeps `failure_locations` whose `place_key` matches (case-insensitive). Invalid values → **400**. |

**Response** (minimum fields): `computed_at`, `window_hours`, `products`,
`partial_decode_count`, `lint_count`, `top_lint_codes`, `convert_failure_count`,
`iwxxm_validation` (`pass` / `fail` / `skip`), `failure_locations`,
`product_breakdown` (`product` + `failure_count`), optional `icao_filter`.

**Tier 1 dimensions** (per station / window; CAR/CMO profile v1): list and
detail payloads include `tier1_dimensions` (id, label, score_pct, band,
numerator, denominator, source, notes, optional schematron_commit),
`tier2_counts` (NIL/COR/AMD counts only), and `grading_profile`. Missing
schedule → band `grey`. Timeliness with zero reports → `n/a`. Timeliness uses
T2I-observed `ingested_at` as `received_at`. See
[station-health-grading.md](station-health-grading.md). [Corpus: product §F39]

Grade rules (server-side, plain language for operators):

- **Tier 1 availability** uses the station schedule registry (interval, F/P
  hours, TAF type) with ICAO 95% / WDQMS 80/30 bands when a schedule exists.
- Legacy availability score = `min(100, 100 * actual / expected)` when the window has
  enough **ingest**-sourced rows to compare against the fixed cadence (at least
  25% of expected). METAR expects one report per hour. TAF expects one report
  per six hours. SPECI, convert-only samples, and sparse ingest windows score
  presence bands instead of a fixed cadence so quality grades are not crushed
  to near 0%.
- List responses omit stations with **no observations** in the selected window
  (no phantom F / 0% registry rows).
- Solidus rate = solidus characters (`/`) per TAC character in the window.
- Missing-digit rate = counts of `//` and longer solidus runs per record.
- Overall score weights availability 50%, solidus quality 25%, missing-digit
  quality 15%, lint severity 10%. Letter grades: A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60,
  else F.

## Local OpenAPI status and required-field check

This check does not change any request or response. Operator-facing behavior stays as the sections above describe. `POST /api/v1/convert` status 200 includes `ok` and `reports`.

The committed OpenAPI snapshot `apps/frontend/openapi/openapi.json` is compared with local interactions in the repository. The bugs job runs `uv run python scripts/ci/check_openapi_contract.py` with no PactFlow credentials and no broker. The check fails when an operation, an in-scope status, a required JSON request field, or a required JSON response field has no interaction. Path-only tests do not satisfy the check. Acceptance is \*\*\*\*. The implementation is already on `origin/stage` (pull requests and ).
