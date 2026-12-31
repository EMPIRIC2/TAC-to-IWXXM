# Profile source catalog (semantic + exchange)

> **Corpus id**: `domain-profiles` ([CORPUS.md](../../CORPUS.md))  
> **Status**: P0/P1 catalog landed (EV-063 M5 / #913 — deepen continues in mining notes)  
> **Epic**: [#912](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/912)  
> **ADR**: [](../adr/-semantic-vs-exchange-profiles.md) (Accepted)

Authoritative-source catalog for **semantic** (TAC→IWXXM) and **exchange** (routing/packaging)
profiles. This directory is the standing SoT for profile *evidence*; implementation lives in
`packages/tac2iwxxm` and `packages/dissemination`.

## Scope

| Kind | Examples | Owns |
|------|----------|------|
| **Semantic** | `ICAO_2025` | TAC parse rules, RMK policy |
| **Exchange** | `GLOBAL_AFS`, `APAC_ROBEX`, `EUR_RODEX`, `AFI`, `CAR_SAM` | Bulletin/filename/routing packaging — **not** TAC grammar |

**Not here:** F16–F19 dissemination **destination** credentials (memory-only BYOC).

## Catalog layout (target)

```
profiles/
  README.md                      # this file
  catalog.yaml                   # machine index (URLs, gaps, priority)
  semantic/
    ICAO_2025.md                 # P0 implemented
  exchange/
    GLOBAL_AFS.md                # P0 implemented (EV-065 / #921)
    APAC_ROBEX.md … CAR_SAM.md   # P2 stubs (EV-065/086)
    ...
```

## Relationship to `docs/domain/mining/`

Mining notes under [`../mining/`](../mining/) are **transitory** working extracts. Promote
durable profile citations into this catalog (or linked domain rules docs) when #913 closes a
source row. Do not treat mining notes alone as profile SoT.

## Initial canonical map (F35)

| Canonical semantic ID | Legacy alias (until #1025) | Primary sources (starter) |
|-----------------------|----------------------------|---------------------------|
| `ICAO_2025` | `annex3` | ICAO Annex 3; WMO IWXXM 2025-2; PANS-MET |

Exchange default: `GLOBAL_AFS`; see [`exchange/GLOBAL_AFS.md`](exchange/GLOBAL_AFS.md).

## Catalog index

Machine-readable index: [`catalog.yaml`](catalog.yaml): profile rows with source URLs,
access tier, vendor pins, gaps, and mining-note cross-refs.

| Priority | Semantic | Exchange |
|----------|----------|----------|
| **P0** | `ICAO_2025` | `GLOBAL_AFS` (default) |
| **P2** | — | `APAC_ROBEX`, `EUR_RODEX`, `AFI`, `CAR_SAM` |

## Open gaps (#913 deepen)

Closeout triage: [`mining/EV-M1-913-source-triage.md`](mining/EV-M1-913-source-triage.md)
(EV-M1-five-remaining / 2026-09-09).

- [x] `catalog.yaml` with URL + access tier + gap status per profile id  
- [x] Regional exchange **source pins** for ROBEX / RODEX / AFI (EV-090); `CAR_SAM` handbook **deferred gap**  
- [ ] ROBEX/RODEX **full handbook rule matrices**: exchange deepen residual (URLs mined; matrices outside `#913` AC)

## References

- [GAMET-spike.md](GAMET-spike.md) — EV-089 parse-only; EV-094 reaffirm
- [](../../adr/-semantic-vs-exchange-profiles.md)
- [#913 Mine ticket](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/913)
- [#1025 Alias cutover](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1025)
