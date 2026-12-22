# Integration contract

> Index: [README.md](README.md) 
> Dissemination channels: [dissemination-posture.md](dissemination-posture.md) 
> Last updated: 2026-12-05

This document states how external systems connect to TAC to IWXXM.
HTTP field shapes remain in [api-contract.md](api-contract.md) and
[api/openapi.json](api/openapi.json).

## Auth

| Rule | Detail |
|------|--------|
| Provider | Supabase Auth issues JWTs |
| API role | `packages/auth` verifies JWTs (JWKS); FE talks to Supabase Auth directly |
| Public routes | Convert, lint, validate, decode, preview, and disseminate stay public |
| Protected routes | Long-term work sessions require a Bearer JWT |

## Product database

| Rule | Detail |
|------|--------|
| Engine | DigitalOcean Postgres |
| Access | `DATABASE_URL` from API and worker |
| Not used | Supabase product PostgREST or product database |

## Airport and map data

| Rule | Detail |
|------|--------|
| Purpose | Station and airspace context for convert and Live map |
| Live map AWC | Server-side fetches to NOAA AWC (Data API + bulk caches); browser calls T2I API only |
| Runways | OurAirports public CSV via API process cache (crosswind helpers) |
| Constraint | Browser keys and provider attribution must follow UI style and privacy rules |

## Dissemination sinks

| Rule | Detail |
|------|--------|
| Pattern | Backend-mediated bring-your-own-credentials |
| Secrets | Memory-only for one send |
| Allowlist | `DISSEMINATION_EGRESS_ALLOWLIST` required |
| Pathways | Multi-database URI, WIS2, EDIS, and AMHS/SWIM/AFS **ship features superseded** (F16–F19 / FR drop M1); library stubs and packaging helpers may remain |
| Channel posture | See [dissemination-posture.md](dissemination-posture.md): AMHS Extended/FTBP is the official IWXXM international route; WIS2 is supplementary; eDIS is TAC/backup until NWS confirms IWXXM in writing |
| IWXXM emit | COLLECT + L-series + `A_…xml.gz`; never append AFTN `NNNN` to IWXXM XML |

## Frontend to API

| Rule | Detail |
|------|--------|
| Discovery | Runtime `/config.json` or build-time API base URL |
| CORS | API `METAR_CORS_ORIGINS` / profile `corsOrigins` must list the UI origin |

## Local feeder

Historical notes may exist under local `docs/integration/`. Prefer this contract
and OpenAPI for new work.
