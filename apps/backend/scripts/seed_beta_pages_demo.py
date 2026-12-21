"""Seed a LOCAL database with demo data for the Beta pages (dev and e2e only).

Writes 30 days of METAR and TAF records for twelve stations into the station
health tables and the latest reports into the live-map cache, so Station
health, Live map and Live feed show realistic states on a laptop. Every row
is marked with source ``demo-seed`` and the script refuses any database host
other than localhost / 127.0.0.1, so it cannot touch staging or production.

Usage (from ``apps/backend``)::

    ../../.venv/bin/python scripts/seed_beta_pages_demo.py \
        --database-url postgresql+psycopg://phase4:phase4@127.0.0.1:18142/t2i_phase4

[Corpus: tests] [Corpus: fr FR-090 FR-091]
"""

from __future__ import annotations

import argparse
import json
import random
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import urlparse

from sqlalchemy import bindparam, create_engine, text
from sqlalchemy.engine import Connection

SOURCE = "demo-seed"
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


@dataclass(frozen=True)
class DemoStation:
    """One demo station and how well it reports.

    Attributes
    ----------
    icao, name, lat, lon :
        Station identity and position.
    metar_late, taf_late :
        Share of reports received late.
    missing :
        Share of hourly METARs not received.
    lint_errors :
        Share of reports with a TAC syntax error.
    convert_errors :
        Reports that fail to convert in 30 days.
    warn_share :
        Share of converted reports with a warning.
    issue :
        Issue code used for the station's errors and warnings.
    taf :
        Whether the station issues TAFs.
    """

    icao: str
    name: str
    lat: float
    lon: float
    metar_late: float
    taf_late: float
    missing: float
    lint_errors: float
    convert_errors: int
    warn_share: float
    issue: str
    taf: bool = True


STATIONS: tuple[DemoStation, ...] = (
    DemoStation("TTPP", "Piarco", 10.595, -61.337, 0.02, 1.0, 0.01, 0.0, 0, 0.01, "INVALID_REMARK"),
    DemoStation("TBPB", "Grantley Adams", 13.075, -59.493, 0.01, 0.02, 0.0, 0.0, 0, 0.002, "INVALID_REMARK"),
    DemoStation(
        "TKPK",
        "Robert L. Bradshaw",
        17.311,
        -62.719,
        0.04,
        0.0,
        0.03,
        0.01,
        2,
        0.015,
        "CLOUD_HEIGHT_NOT_ASCENDING",
        taf=False,
    ),
    DemoStation("TNCM", "Princess Juliana", 18.041, -63.109, 0.03, 0.03, 0.01, 0.0, 0, 0.006, "INVALID_REMARK"),
    DemoStation("TAPA", "V.C. Bird", 17.137, -61.793, 0.09, 0.04, 0.04, 0.02, 4, 0.02, "INVALID_VISIBILITY"),
    DemoStation("TLPL", "Hewanorra", 13.733, -60.953, 0.03, 0.04, 0.02, 0.07, 31, 0.044, "INVALID_WIND"),
    DemoStation("TGPY", "Maurice Bishop", 12.004, -61.786, 0.02, 0.03, 0.01, 0.0, 0, 0.003, "INVALID_REMARK"),
    DemoStation("MKJP", "Norman Manley", 17.936, -76.788, 0.01, 0.01, 0.0, 0.0, 1, 0.006, "INVALID_REMARK"),
    DemoStation("SYCJ", "Cheddi Jagan", 6.499, -58.254, 0.04, 0.05, 0.03, 0.01, 3, 0.012, "AMD_PRESENT"),
    DemoStation("MZBZ", "Philip Goldson", 17.539, -88.308, 0.05, 0.10, 0.06, 0.03, 6, 0.03, "INVALID_VISIBILITY"),
    DemoStation("KJFK", "New York JFK", 40.640, -73.779, 0.0, 0.0, 0.0, 0.0, 0, 0.001, "INVALID_REMARK"),
    DemoStation("EGLL", "London Heathrow", 51.470, -0.454, 0.0, 0.01, 0.0, 0.0, 0, 0.0005, "INVALID_REMARK"),
)


def require_local(url: str) -> str:
    """Return a psycopg URL for a local database or stop.

    Parameters
    ----------
    url :
        SQLAlchemy URL from the command line.

    Returns
    -------
    str
        URL with the psycopg driver.

    Raises
    ------
    SystemExit
        When the host is not local.
    """
    host = urlparse(url.replace("+asyncpg", "").replace("+psycopg", "")).hostname or ""
    if host not in _LOCAL_HOSTS:
        raise SystemExit(f"Refusing to seed non-local database host {host!r}")
    for prefix in ("postgresql+asyncpg://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def metar_text(station: DemoStation, at: datetime, rng: random.Random, *, bad: bool) -> str:
    """Build one plausible METAR for a station and time.

    Parameters
    ----------
    station :
        Demo station.
    at :
        Observation time.
    rng :
        Random source.
    bad :
        Put a malformed wind group in.

    Returns
    -------
    str
        METAR text.
    """
    wind = "100018G30KT" if bad else f"{rng.choice([70, 80, 90, 100, 110]):03d}{rng.randint(6, 16):02d}KT"
    cloud = rng.choice(["FEW020", "FEW022", "SCT020", "FEW024 SCT045", "BKN018"])
    temp = rng.randint(27, 32) if station.lat < 30 else rng.randint(2, 12)
    dew = temp - rng.randint(5, 8)
    qnh = rng.randint(1010, 1016)
    return f"METAR {station.icao} {at:%d%H%M}Z {wind} 9999 {cloud} {temp:02d}/{dew:02d} Q{qnh} NOSIG="


def taf_text(station: DemoStation, issued: datetime, start: datetime) -> str:
    """Build one plausible 24-hour TAF.

    Parameters
    ----------
    station :
        Demo station.
    issued :
        Issue time.
    start :
        Validity start.

    Returns
    -------
    str
        TAF text.
    """
    end = start + timedelta(hours=24)
    return (
        f"TAF {station.icao} {issued:%d%H%M}Z {start:%d%H}/{end:%d%H} 09012KT 9999 SCT020 "
        f"TEMPO {start:%d%H}/{(start + timedelta(hours=4)):%d%H} 5000 SHRA BKN015="
    )


def _insert_record(conn: Connection, row: dict[str, object]) -> None:
    """Insert one station_tac_records row.

    Parameters
    ----------
    conn :
        Open connection.
    row :
        Column values.
    """
    conn.execute(
        text(
            "INSERT INTO station_tac_records (icao, product, observed_at, ingested_at, tac_text, source,"
            " solidus_count, missing_digit_count, lint_error_count, lint_warning_count, convert_ok,"
            " file_format, issue_codes) VALUES (:icao, :product, :observed_at, :ingested_at, :tac,"
            " :source, 0, 0, :lint_errors, :lint_warnings, :convert_ok, 'tac', CAST(:issues AS json))"
        ),
        row,
    )


def seed_station(conn: Connection, station: DemoStation, now: datetime, rng: random.Random) -> None:
    """Write 30 days of records for one station.

    Parameters
    ----------
    conn :
        Open connection.
    station :
        Demo station.
    now :
        Current time.
    rng :
        Random source.
    """
    conn.execute(
        text(
            "INSERT INTO station_registry (icao, name, latitude, longitude, first_seen_at, last_seen_at,"
            " updated_at) VALUES (:icao, :name, :lat, :lon, :first, :now, :now)"
            " ON CONFLICT (icao) DO UPDATE SET name = EXCLUDED.name, last_seen_at = EXCLUDED.last_seen_at"
        ),
        {
            "icao": station.icao,
            "name": station.name,
            "lat": station.lat,
            "lon": station.lon,
            "first": now - timedelta(days=30),
            "now": now,
        },
    )
    start = (now - timedelta(days=30)).replace(minute=0, second=0, microsecond=0)
    hours = int((now - start).total_seconds() // 3600)
    error_hours = set(rng.sample(range(hours), station.convert_errors))
    for hour in range(hours):
        obs = start + timedelta(hours=hour)
        if rng.random() < station.missing:
            continue
        bad = hour in error_hours
        lint_error = bad or rng.random() < station.lint_errors
        warn = not bad and rng.random() < station.warn_share
        delay = rng.randint(12, 40) if rng.random() < station.metar_late else rng.randint(1, 6)
        _insert_record(
            conn,
            {
                "icao": station.icao,
                "product": "metar",
                "observed_at": obs,
                "ingested_at": obs + timedelta(minutes=delay),
                "tac": metar_text(station, obs, rng, bad=bad),
                "source": SOURCE,
                "lint_errors": 1 if lint_error else 0,
                "lint_warnings": 1 if warn else 0,
                "convert_ok": not bad,
                "issues": json.dumps([station.issue] if (lint_error or warn) else []),
            },
        )
        if station.taf and obs.hour % 6 == 0 and hour + 6 < hours:
            validity = obs + timedelta(hours=6)
            issued = validity - timedelta(minutes=40)
            lead = -rng.randint(5, 30) if rng.random() < station.taf_late else rng.randint(32, 55)
            _insert_record(
                conn,
                {
                    "icao": station.icao,
                    "product": "taf",
                    "observed_at": issued,
                    "ingested_at": validity - timedelta(minutes=lead),
                    "tac": taf_text(station, issued, validity),
                    "source": SOURCE,
                    "lint_errors": 0,
                    "lint_warnings": 0,
                    "convert_ok": True,
                    "issues": "[]",
                },
            )


def seed_live_map(conn: Connection, now: datetime, rng: random.Random) -> None:
    """Put the latest METAR and TAF of each station into the live-map cache.

    Parameters
    ----------
    conn :
        Open connection.
    now :
        Current time.
    rng :
        Random source.
    """
    conn.execute(
        text("DELETE FROM live_map_reports WHERE place_key IN :keys").bindparams(bindparam("keys", expanding=True)),
        {"keys": [s.icao for s in STATIONS]},
    )
    obs = now.replace(minute=0, second=0, microsecond=0)
    for index, station in enumerate(STATIONS):
        bad = station.icao == "TLPL"
        tac = metar_text(station, obs, rng, bad=bad)
        issues = [f"{station.issue}: demo issue"] if station.warn_share > 0.02 or bad else []
        delay = 18 if station.icao == "MZBZ" else 2 + index % 4
        conn.execute(
            text(
                "INSERT INTO live_map_reports (place_key, product, observed_at, tac, latitude, longitude,"
                " iwxxm, issues_json, translation_status, received_at) VALUES (:k, 'metar', :obs, :tac,"
                " :lat, :lon, :iwxxm, :issues, :status, :received)"
            ),
            {
                "k": station.icao,
                "obs": obs.isoformat().replace("+00:00", "Z"),
                "tac": tac,
                "lat": station.lat,
                "lon": station.lon,
                "iwxxm": None if bad else "<iwxxm:METAR/>",
                "issues": json.dumps(issues),
                "status": "failed" if bad else "ok",
                "received": obs + timedelta(minutes=delay),
            },
        )


def main() -> None:
    """Parse arguments and seed the database."""
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--database-url", required=True)
    parser.add_argument("--seed", type=int, default=1218)
    args = parser.parse_args()
    engine = create_engine(require_local(args.database_url))
    rng = random.Random(args.seed)
    now = datetime.now(UTC)
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM station_tac_records WHERE source = :s"), {"s": SOURCE})
        for station in STATIONS:
            seed_station(conn, station, now, rng)
        seed_live_map(conn, now, rng)
    print(f"Seeded {len(STATIONS)} stations at {now:%Y-%m-%d %H:%M} UTC")


if __name__ == "__main__":
    main()
