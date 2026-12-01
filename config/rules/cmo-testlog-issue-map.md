# CMO test-log issue map (EV-cmo-testlog-regressions)

> [Corpus: domain] · Twin coordination for fix siblings · 2026-12-01

Maps distinctive CMO Week 1–2 test-log failure modes to catalog issue ids,
pipeline role (lint / convert / validate), owners, and representative T00x cases.

**Citation note:** User feedback said “WMO-360” for VCSH. This repo’s
[RULE_SOURCE_URLS.md](./RULE_SOURCE_URLS.md) and the WMO Codes Registry place
VCSH under **WMO-No. 306 Code table 4678**
(`https://codes.wmo.int/306/4678/VCSH`). Do not invent a WMO-360 weather-code cite.

| # | Failure mode | Primary issue id(s) | Role | Severity | Owner sibling | T00x (representative) |
|---|--------------|---------------------|------|----------|---------------|------------------------|
| 1 | WMO heading in TAF console | `INVALID_AHL` (+ convert heading peel) | lint / convert | error | TAF change groups | T002, T003 |
| 2 | Missing TAF change indicators / TEMPO as prevailing | `TAF_CHANGE_INDICATOR_MISSING` | convert | error | TAF change groups | T002–T007, T012, T051, T059 |
| 3 | Missing time after change indicator | `CHANGE_GROUP_MISSING_PERIOD` | lint | error | TAF change groups | T012 family |
| 4 | TEMPO/BECMG without conditions | `CHANGE_GROUP_EMPTY` | lint | warning | TAF change groups | T012 |
| 5 | Inferred issue/obs month-year (no future) | `INFERRED_BULLETIN_MONTH` | convert | info | Date month inference | T002, T023, T024 |
| 6 | Soft preview vs validate mismatch | `SOFT_PREVIEW_NOT_AUTHORITATIVE`, `OUTPUT_VALIDATION_WARNING` | validate / UX | info / warning | Soft preview parity | T002–T007, T023–T030, T061 |
| 7 | False `AIRPORT_ICAO` | `AIRPORT_ICAO` | validate | error | Soft preview parity | T002 (TTPP) |
| 8 | VCSH validity | `VCSH_PRESENT`, fix false `INVALID_WEATHER` | lint | info / error | VCSH weather | T025+, T061–T070 |
| 9 | RMKS residual when remarks enabled | `REMARKS_EXCLUDED`, `REMARKS_RETAINED`, `REMARKS_MARKER_RESIDUAL`, `NATIONAL_RMK_NOT_INTERNATIONAL` | convert / lint | info / warning | Remarks → IWXXM | T025 / remarks E2E cases |
| 10 | Wind variation residual | `CONVERT_RESIDUAL_WIND_VARIATION`, `WIND_VARIATION_SPAN` | convert / lint | warning / error | Wind / TREND / vis | T026 |
| 11 | TREND residual / trend vs present wx | `CONVERT_RESIDUAL_TREND`, `TREND_*` | convert / lint | warning | Wind / TREND / vis | T028, T031 |
| 12 | Min vis + direction missing | `CONVERT_MISSING_MIN_VIS_DIRECTION`, `DIRECTIONAL_VISIBILITY_FORMAT` | convert / lint | warning / error | Wind / TREND / vis | T060, T068 |
| 13 | Missing visibility not flagged | `MISSING_VISIBILITY` | lint | error | Wind / TREND / vis | T065 |
| 14 | Dual prevailing / TREND vis leak | `DUAL_PREVAILING_VISIBILITY`, `TREND_VIS_AS_PREVAILING` | convert | error | Wind / TREND / vis | T065, T066 |
| 15 | TS residual; TS without CB | `TS_WITHOUT_CB` (+ decode TS as weather) | lint | warning | TAF TS/CB | T019 |
| 16 | SIGMET CNL false error | `INVALID_SIGMET_CNL`, `SIGMET_CNL` | lint | error / info | SIGMET convert | T033–T038 |
| 17 | SIGMET sequence/movement residuals | `SIGMET_SEQUENCE`, `INVALID_STNR_MOVEMENT`, `PARTIAL_DECODE` | lint / convert | error / warning | SIGMET convert | T033–T038 |
| 18 | SIGMET thin/incomplete convert | `SIGMET_CONVERT_INCOMPLETE`, `TRANSLATION_FAILED` | convert | warning | SIGMET convert | T033–T038 |

## Pass / fail examples

Operator pass/fail TAC (or short IWXXM notes) live in
`apps/frontend/src/data/ruleCatalogExamples.json` keyed by issue code.

## Registry surfaces

| Surface | Path |
|---------|------|
| Lint IssueSpec | `packages/tac-validate/src/tac_validate/issue_registry/` |
| Convert / validate catalog | `config/rules/iwxxm_validation_catalog.json` |
| Merged operator catalog | `config/rules/ISSUE_CATALOG.{json,md}` (`make catalog-regen`) |
| Provenance | `config/rules/PROVENANCE_MAP.json` |
