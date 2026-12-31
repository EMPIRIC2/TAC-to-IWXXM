"""Coverage for annex3_emit shared helpers (EV-037 TD-2)."""

from __future__ import annotations

import pytest
from tac2iwxxm.profiles.annex3_emit.xml_values import format_coordinate, namespace_of, sigmet_phenomenon_href


def test_annex3_emit_ns_known_versions() -> None:
    assert namespace_of("2025-2") == "http://icao.int/iwxxm/2025-2"
    assert namespace_of("2023-1") == "http://icao.int/iwxxm/2023-1"


def test_annex3_emit_ns_unknown_version_raises() -> None:
    with pytest.raises(ValueError, match="unsupported iwxxm_version"):
        namespace_of("2099-9")


def test_annex3_emit_fmt_coord() -> None:
    assert format_coordinate(12.0) == "12"
    assert format_coordinate(12.34) == "12.34"


def test_sigmet_phenomenon_href_sigwx_vs_airwx() -> None:
    """SigWx codes stay on SigWxPhenomena; AIRMET vocab uses AirWxPhenomena."""
    assert sigmet_phenomenon_href("SEV_MTW").endswith("SigWxPhenomena/SEV_MTW")
    assert sigmet_phenomenon_href("OCNL_TS").endswith("AirWxPhenomena/OCNL_TS")
    assert sigmet_phenomenon_href("").endswith("AirWxPhenomena/")
