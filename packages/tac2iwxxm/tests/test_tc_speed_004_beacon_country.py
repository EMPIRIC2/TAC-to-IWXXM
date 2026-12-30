"""TC-SPEED-004: a beacon of a US report is never a beacon of another country.

Nothing is injected: tests and the deployed app use the same source. Positions are FAA data of 2026-12-24.

[Corpus: tests TC-SPEED-004] [Corpus: data-integrations] D-050
"""

from __future__ import annotations

import pytest
from reference_lookup.lookup import ShippedSource
from tac2iwxxm.geometry.reference_point import load_vor_reference_points, resolve_vor

from tac2iwxxm import convert

TAC = "YUDD SIGMET 6 VALID 101200/101600 YUSO-\nYUDD SHANLON FIR/UIR SEV ICE FCST FROM {} MOV NE 30KT NC=\n"
# In the table because the shipped file has no beacon, or two, with this id; the published position.
# AMA is not here: AirNav has no such beacon, and the other sources do not agree on its place.
TABLE_ONLY = {
    "CLE": (41.4190, -81.8501),
    "IND": (39.8147, -86.3675),
    "LSU": (30.4851, -91.2941),
    "LWT": (47.0530, -109.6060),
    "MIA": (25.7960, -80.2898),
    "MMB": (36.3437, -99.8801),
    "OKC": (35.3586, -97.6092),
    "ORD": (41.9876, -87.9048),
    "PHX": (33.4330, -111.9702),
    "SLC": (40.8503, -111.9819),
    "TLH": (30.5562, -84.3739),
    "TRV": (27.6784, -80.4897),
}


@pytest.mark.parametrize(
    ("ident", "position"),
    [
        ("OKC", "35.3586 -97.6092"),
        ("CLE", "41.4190 -81.8501"),
        ("SLC", "40.8503 -111.9819"),
        ("OBH", "41.3757 -98.3536"),
        ("FSD", "43.6495 -96.7812"),
        ("MSS", "44.9144 -74.7227"),
    ],
)
def test_a_sigmet_is_at_the_us_beacon(ident: str, position: str) -> None:
    result = convert(TAC.format(ident), product="SIGMET", profile="US_FAA_NWS", iwxxm_version="2025-2")
    assert result.ok, result.issues
    assert position in (result.xml or "")


@pytest.mark.parametrize("ident", sorted(load_vor_reference_points().keys() - {"AMA"}))
def test_each_table_row_is_at_the_published_position(ident: str) -> None:
    """The table alone and the deployed app give the same place, within one minute of arc."""
    row = load_vor_reference_points()[ident]
    found = TABLE_ONLY.get(ident) or ShippedSource().lookup(ident)
    assert (row["lat"], row["lon"]) == pytest.approx(found, abs=1 / 60)
    assert resolve_vor(ident) == pytest.approx(found, abs=1 / 60)
