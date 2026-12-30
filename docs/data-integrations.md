# Data integrations

> Index: [README.md](README.md) 
> Last updated: 2026-11-10

This document lists external and internal data systems that the product uses.
Flow order lives in [data-flows.md](data-flows.md).

## Systems

| System | Direction | Data | Auth / control |
|--------|-----------|------|----------------|
| Supabase Auth | In | JWT claims (user id) | Publishable key in browser; secret on API for Auth routes |
| DigitalOcean Postgres | In/Out | Work sessions, worker store/quarantine, optional audit | `DATABASE_URL` |
| Vendor schema snapshots | In | XSD, Schematron, codelists | Read-only files in git |
| Map providers | In | Map context for Live map | NOAA AWC Data API + bulk caches (no key); OurAirports runways (public domain); OSM tiles in browser |
| Airport and station reference | In | ICAO coordinates and related lookup | Files in the `reference-lookup` package. `make update-reference-locations` refreshes them; a conversion downloads nothing (D-049). Beacons are US beacons and Canadian VORs only, because other countries use the same ids (D-050). Station names for decode come from `apps/backend/src/data/airports.json` (D-051) |
| WIS2, EDIS, AMHS, AFS, and SQL sinks | Out | IWXXM or packaged payloads | Memory-only credentials plus egress allowlist |
| Near-realtime ingest source | In | TAC bulletins or files for the ingest worker | Worker service credentials |
| PyPI and GHCR | Out | Package and image artifacts | Release CI credentials |

## Rules

1. Do not use Supabase as the product database.
2. Do not persist dissemination credentials.
3. Do not fetch live WMO HTML membership in pull-request CI.
4. Record new integrations here and in [integration-contract.md](integration-contract.md)
 in the same change set.
