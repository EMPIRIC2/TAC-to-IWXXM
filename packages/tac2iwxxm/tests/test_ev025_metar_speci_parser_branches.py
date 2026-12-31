"""Parser-branch coverage for METAR/SPECI groups."""

from __future__ import annotations

from tac2iwxxm.slot_builders.metar_speci.trends import _parse_trend_group


def test_trend_wx() -> None:
    ir = {"day": 15, "hour": 18, "minute": 0, "station": "KJFK"}
    trend = _parse_trend_group(ir, "TEMPO", "1200 -RA BR NSC")
    assert trend is not None
    assert trend.get("weather")
    assert trend.get("cloud_nsc") is True
    cavok = _parse_trend_group(ir, "BECMG", "CAVOK")
    assert cavok is not None
    assert cavok.get("cavok") is True


def test_rvr_metre_ft() -> None:
    from tac2iwxxm.slot_builders.metar_speci import parse_metar_speci

    ir_m = parse_metar_speci(
        "METAR KJFK 151800Z 18008KT 3SM R04/M0200V0600N 10/05 A2992",
        product="METAR",
    )
    assert ir_m["rvr"]["variable"] is True
    ir_ft = parse_metar_speci(
        "METAR KJFK 151800Z 18008KT 3SM R04/P6000FT 10/05 A2992",
        product="METAR",
    )
    assert ir_ft["rvr"]["mean_m"] > 1000
