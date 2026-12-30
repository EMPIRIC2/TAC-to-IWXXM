#!/usr/bin/env python3
"""Refresh the beacon and airport locations that ship with ``reference-lookup``.

The lookup itself never downloads anything. Run ``make update-reference-locations``
from time to time, look at the changed lines, and commit them.

Only US reports name a beacon as a place, and the list of the Aviation Weather Center has US
beacons and a few Canadian VORs. An id is used again in other countries, so the beacon file keeps
nothing else (D-050).
"""

from __future__ import annotations

import csv
import io
import re
from pathlib import Path

import httpx

_REPO = Path(__file__).resolve().parents[2]
DATA = _REPO / "packages/reference-lookup/src/reference_lookup/data"
_BASE = "https://davidmegginson.github.io/ourairports-data"
# Name of the file -> its address, and the ids that the lookup can ask for.
SOURCES = {
    "navaids": (f"{_BASE}/navaids.csv", re.compile(r"[A-Z]{3}")),
    "airports": (f"{_BASE}/airports.csv", re.compile(r"[A-Z0-9]{4}")),
}
_UNITED_STATES = frozenset({"US", "AS", "GU", "MP", "PR", "VI"})
_CANADA = "CA"


def _degrees(text: str) -> str:
    """Write an angle with at most six decimals (0.1 m)."""
    return f"{float(text):.6f}".rstrip("0").rstrip(".")


def _of_us_reports(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """Keep the US beacons, and a Canadian VOR when no US beacon has its id."""
    american = {row["ident"] for row in rows if row["iso_country"] in _UNITED_STATES}
    return [
        row
        for row in rows
        if row["iso_country"] in _UNITED_STATES
        or (
            row["iso_country"] == _CANADA
            and "NDB" not in row["type"]
            and row["ident"] not in american
        )
    ]


def _rows(locations: list[dict[str, str]], wanted: re.Pattern[str]) -> list[str]:
    """Keep the id and the position of each location that the lookup can ask for."""
    rows = [
        (
            row["ident"].strip().upper(),
            row["latitude_deg"].strip(),
            row["longitude_deg"].strip(),
        )
        for row in locations
    ]
    return sorted(
        f"{ident},{_degrees(lat)},{_degrees(lon)}"
        for ident, lat, lon in rows
        if wanted.fullmatch(ident) and lat and lon
    )


def update(folder: Path, client: httpx.Client) -> dict[str, int]:
    """Download both files, then write them. Return the number of locations."""
    found: dict[str, list[str]] = {}
    for name, (url, wanted) in SOURCES.items():
        response = client.get(url)
        response.raise_for_status()
        locations = list(csv.DictReader(io.StringIO(response.text)))
        if name == "navaids":
            locations = _of_us_reports(locations)
        found[name] = _rows(locations, wanted)
    for name, rows in found.items():
        lines = ["ident,latitude_deg,longitude_deg", *rows]
        (folder / f"{name}.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {name: len(rows) for name, rows in found.items()}


def main() -> int:
    """Refresh the files of the package."""
    with httpx.Client(timeout=60) as client:
        for name, count in update(DATA, client).items():
            print(f"{name}: {count} locations")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
