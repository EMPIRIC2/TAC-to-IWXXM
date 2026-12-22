# Station health grading (F39 Tier 1)

[Corpus: product §F39] [Corpus: api] [Corpus: domain] [Corpus: tests]

Standing delta for **station-by-station** health dimensions with published
WMO / ICAO sources. Replaces ad-hoc composite-only grading as the operator
primary surface. Legacy solidus / lint scores remain for continuity.

## TL;DR

- Grade **per ICAO station**, not only region aggregates.
- **CAR/CMO profile v1:** ICAO **95%** compliant line; WDQMS **80 / 30**
  degradation bands; METAR timely ≤ **6 min** (EUR Doc 018; ROC London is the
  CAR gateway); TAF available **≥ 30 min** before validity start (CAR/SAM).
- Nine **Tier 1** metrics have published thresholds and are computable in T2I.
- **Tier 2** = counts / flags only (no invented pass lines).
- **Tier 3** deferred (TAF Attachment B accuracy, WDQMS O–B, composite weight
  freeze). Label the **5 hPa/h** pressure-jump check as a **T2I heuristic**.
- Prerequisites: schedule registry, first-ingest `received_at` (`ingested_at`,
  labeled **T2I-observed**), Schematron commit stored with scores.

## Findings

1. WDQMS grades availability against schedule (bands >100% pink, ≥80% green,
   ≥30% orange, <30% red, 0 black, grey not expected). It does not replace
   aviation OPMET indices.
2. ICAO regional OPMET monitoring uses a **95%** availability / timeliness line
   (APAC MET SG/28-02; GREPECAS 12/64 goal). Annex 3 sets rules, not the 95%
   performance index.
3. CMO consumes WMO / ICAO thresholds; it does not publish a separate numeric
   station grade. Cite sources per dimension.
4. Existing T2I surface (live windows, WMO region filter,
   `GET /api/v1/station-health/eval-benchmark`, FR-047 / FR-072) stays; Tier 1
   dimensions extend list / detail payloads.
   `GET /api/v1/station-health/{icao}/series` returns one Tier 1 dimension per
   time bucket; see [api-contract.md](api-contract.md).

## Tier 1 metrics (definite)

| # | Id | Formula | Threshold | Source |
|---|----|---------|-----------|--------|
| 1 | `metar_availability` | non-NIL METARs ÷ expected slots (op hours) | ≥95% A; 80–<95% B; 30–<80% orange; >0–<30% red; 0 black; >100% pink | APAC MET SG/28-02, GREPECAS 12/64; WDQMS 80/30 |
| 2 | `metar_timeliness` | received ≤6 min after obs ÷ received | ≥95% | EUR Doc 018 (T2I-observed `received_at`) |
| 3 | `taf_availability` | TAFs ÷ scheduled cycles | ≥95% (same bands as METAR) | CAR/SAM ANP / regional 95% |
| 4 | `taf_timeliness` | share received 60–30 min before validity start | ≥95% | Annex 3 ≤1 h early; CAR/SAM ≥30 min before |
| 5 | `tac_syntax_validity` | parse-clean ÷ received | 100% expected | WMO-No. 306 FM 15/16/51 |
| 6 | `iwxxm_xsd_pass` | XSD pass ÷ outputs | 100% expected | WMO-No. 306 FM 205 / IWXXM 2025-2 |
| 7 | `iwxxm_schematron_pass` | Schematron pass ÷ outputs | 100% expected; store commit | EUR Doc 018 originator validate |
| 8 | `metar_rule_conformance` | Annex 3 deterministic checks ÷ received | 100% expected | Annex 3 App 3 / PANS-MET |
| 9 | `taf_rule_conformance` | structural checks ÷ received | 100% expected | Annex 3 ch. 6 |

### METAR rule checks (metric 8)

Dew point ≤ temperature; gust only if ≥10 kt above mean; `dddVddd` only if
variation ≥60°; visibility on Annex 3 grid; QNH 850–1100 hPa; BR 1000–5000 m /
FG <1000 m; visibility ≤5000 m needs weather/obscuration; CAVOK used correctly.

### TAF rule checks (metric 9)

Validity ≤30 h; one valid TAF at a time; AMD starts at preceding whole hour;
CNL handled.

## Tier 2 (counts / flags only)

Possible missed SPECI; maintenance indicators (`$`, `…NO`, `/////`); NIL / COR /
AMD rates; metadata completeness. No official grade thresholds.

## Tier 3 (deferred)

TAF forecast accuracy (Attachment B); O–B vs NWP; composite weight finalization;
5 hPa/h pressure jump as labeled heuristic only.

## Prerequisites

| Id | Requirement | Fail-closed behaviour |
|----|-------------|------------------------|
| SH-001 | Schedule: interval 30/60, F/P hours, TAF type | Missing schedule → **grey / not graded**, not red |
| SH-010 | `received_at` at first ingest | Use `ingested_at`; label **T2I-observed** |
| SH-021 | Schematron commit with scores | Missing commit → dimension flagged incomplete |

## Availability bands (D1)

| Band | Availability | Colour | Meaning |
|------|--------------|--------|---------|
| A | ≥95% | green | ICAO-compliant |
| B | 80–<95% | yellow | WMO normal, ICAO-deficient |
| C | 30–<80% | orange | WDQMS ≥30% issues |
| F | >0–<30% | red | WDQMS <30% |
| — | 0 | black | not received |
| flag | >100% | pink | metadata / duplicate |
| n/a | not expected | grey | no schedule / outside hours |

## Recommendations

1. Keep CAR/CMO profile v1 explicit in versioned config
   (`config/profiles/station-health/car-cmo-v1.json`).
2. Build / load schedule registry before trusting availability.
3. Separate station health from pipeline health (T2I-observed timeliness).
4. Pin Schematron commit on every IWXXM score.
5. Defer D11 / D12.

## Caveats

- Some regional thresholds (95%, 6 min, CAR/SAM 30 min) came from search
  extracts; verify against full ICAO PDFs before freezing.
- Attachment A wind-speed / temperature values not verified here.
- Composite weights are a **T2I design choice**, not a WMO/ICAO standard.
- CAR SADIS 95% / 74.3% figures are historical (GREPECAS era).

## Test anchors

SH-001 schedule missing → grey; SH-002 expected counts; SH-004 band boundaries;
SH-010/011/012 timeliness; SH-020–022 TAC/IWXXM; SH-030–036 METAR rules;
SH-050–052 TAF rules; SH-060 maintenance counts; SH-081 citations on API/UI.
