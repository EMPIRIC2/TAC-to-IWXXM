# CMO issues × tests × stage/main live coverage

[Corpus: tests] [Corpus: ops] [Corpus: product] · Updated with CI/CD expansion.

| Column | Meaning |
|--------|---------|
| **Auto** | Offline automated unit/integration tests |
| **E2E** | Playwright (`make test-e2e-cmo` on stage/main) |
| **stage/main CI** | Tester regression + CI/CD bugs kit (`make test-cmo-regression`) and/or E2E CMO |
| **Live staging** | Staging smoke → `make test-live-cmo` (`api.staging.tac-to-iwxxm.com`) |
| **Live main** | Production smoke → `make test-live-cmo` (`api.tac-to-iwxxm.com`) |

Live matrix is compact (1–2 TAC per critical family). Full combinatorial coverage stays offline.

| ID | Issue | Auto | E2E | stage/main CI | Live staging | Live main |
|----|-------|:----:|:---:|:-------------:|:------------:|:---------:|
| CMO-01 | WMO/GTS heading blocks convert | Y | Y | YES | YES | YES |
| CMO-02 | Missing TAF change indicators | Y | Y | YES | YES | YES |
| CMO-03 | Missing time after change indicator | Y | Y | YES | YES | YES |
| CMO-04 | TEMPO/BECMG without conditions | Y | — | YES | YES | YES |
| CMO-05 | Inferred issue–obs month-year | Y | — | YES | — | — |
| CMO-06 | Soft preview vs validate / OVW | Y | — | YES | — | — |
| CMO-07 | False AIRPORT_ICAO | Y | — | YES | — | — |
| CMO-08 | VCSH/VCTS false INVALID_WEATHER | Y | — | YES | YES | YES |
| CMO-09 | RMKS/RMK residual | Y | Y | YES | YES | YES |
| CMO-10 | Wind variation residual | Y | Y | YES | — | — |
| CMO-11 | TREND residual | Y | Y | YES | — | — |
| CMO-12 | Min visibility + direction | Y | Y | YES | — | — |
| CMO-13 | MISSING_VISIBILITY | Y | — | YES | — | — |
| CMO-14 | Dual prevailing / TREND vis | Y | Y | YES | — | — |
| CMO-15 | TS without CB | Y | — | YES | YES | YES |
| CMO-16 | SIGMET CNL | Y | Y | YES | YES | YES |
| CMO-17 | SIGMET sequence/movement | Y | Y | YES | — | — |
| CMO-18 | SIGMET thin/incomplete | Y | Y | YES | — | — |
| CMO-19 | COR modifier | Y | — | YES | — | — |
| CMO-20 | Multiline TAF | Y | Y | YES | — | — |
| CMO-21 | SM visibility unit | Y | — | YES | — | — |
| CMO-22 | Recent weather | Y | — | YES | — | — |
| CMO-23 | Validate TAC → XML_SYNTAX | Y | — | YES | — | — |
| CMO-24 | Do-not-publish soft-preview | Y | — | YES | — | — |
| CMO-25 | Incomplete soft-preview tokens | Y | — | YES | YES | YES |
| CMO-26 | Belize incomplete TAF issue time | Y | — | YES | — | — |
| CMO-27 | UX New TAC / top bar / walkthrough | — | Y | YES | — | — |
| CMO-28 | Caps-only / plain-language wind | Y | — | YES | YES | YES |
| CMO-29 | AMD NOT SKED / PROB / SPECI / MKJP | Y | — | YES | — | — |

## How to run

```bash
make test-cmo-regression          # offline kit (CI)
make test-e2e-cmo                 # Playwright CMO
LIVE_API_URL=https://api.staging.tac-to-iwxxm.com make test-live-cmo
LIVE_API_URL=https://api.tac-to-iwxxm.com make test-live-cmo
```

Path inventory: `scripts/ci/cmo_regression_paths.txt`.
