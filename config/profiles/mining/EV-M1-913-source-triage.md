# #913 source triage — EV-M1-five-remaining

> **Ticket:** [#913](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/913)  
> **Cycle:** EV-M1-five-remaining · **Date:** 2026-09-09  
> **Corpus:** [Corpus: domain-profiles]  
> **Status legend:** `mined` | `redirected` | `dead` | `deferred`

Standing index for the mine ticket’s initial URL list. Durable citations live in
`catalog.yaml` / `RULE_SOURCE_URLS` / `PROVENANCE_MAP`; this table is the closeout AC.

## Per-URL triage

| URL | Status | Profile(s) | Proves | Notes |
|-----|--------|------------|--------|-------|
| https://community.wmo.int/media/news/services-aviation-newsletter-issue-22025-december-2025 | mined | `ICAO_2025` | Annex 3 Amd 82 / PANS-MET / IWXXM 2025-2 context | In `catalog.yaml` |
| https://github.com/wmo-im/iwxxm | mined | `ICAO_2025` | XSD + Schematron upstream | Vendor pin via `vendor/manifest.json` |
| https://github.com/wmo-im/iwxxm-modelling | mined | `ICAO_2025` | Modelling / Schematron prep | Dig: `iwxxm-modelling-v2025-2-mining-notes.md` |
| https://wis.wmo.int/AvXML/AvXML-1.1/EARoot/EA5/EA1/EA126.htm | mined | `ICAO_2025` | METAR/SPECI observation model (CAVOK etc.) | AvXML legacy model reference |
| https://community.wmo.int/site/knowledge-hub/.../ahls-aviation-data-over-icao-afs | mined | `GLOBAL_AFS` | AHL / AFS product designators | Exchange packaging |
| https://www.icao.int/APAC/apac-electronic-documents | mined | `APAC_ROBEX` | APAC OPMET / ROBEX entry | Handbook pin EV-090 |
| https://www.icao.int/2024-met-ie-wg-22-all-documents | mined | `APAC_ROBEX` | APAC MET IE status | Meeting bundle |
| https://www.metoffice.gov.uk/sadis/news/1626710838.html | mined | thin / GAMET | SADIS catalogue; GAMET TAC-only note | GAMET spike |

## Mapping (source family → profile → products → dig)

| Source family | Profile id | Products | Dig / rule pointer |
|---------------|------------|----------|--------------------|
| WMO/ICAO baseline | `ICAO_2025` | METAR…VONA | `icao-annex-3-*`, `iwxxm-2025-2-*`, `WMO-306-*` |
| APAC ROBEX / EUR RODEX / AFI | exchange overlays | packaging | EV-090 pins; rule matrices deepen residual |
| CAR/SAM regional handbook | `CAR_SAM` | packaging | **deferred gap** — global OPMET guidelines baseline only |
| SADIS / GAMET | GAMET spike | GAMET | `GAMET-spike.md` |

## Gaps (explicit)

| Gap | Disposition |
|-----|-------------|
| `CAR_SAM` region-specific handbook URL | **deferred** — keep on global OPMET IWXXM Exchange Guidelines |
| `community.wmo.int/iwxxm` live page | **dead** (404) — Wayback dig already in PROVENANCE_MAP |
| ROBEX/RODEX full handbook rule matrices | Exchange deepen residual (URLs mined; matrices not #913 AC) |

## Vendor pin recommendations

| Schema | Status |
|--------|--------|
| `iwxxm` 2025-2 | Already pinned in `vendor/manifest.json` |

## Closeout checklist

- [x] All listed `#913` URLs triaged
- [x] Mapping table present
- [x] Gaps explicit
- [x] Promote newly mined URLs into catalog / RULE_SOURCE_URLS (this PR)
- [x] README Open gaps refreshed
- [ ] Comment + close `#913`; then `#912` epic
