"""TC-EV061-1010 - Validate IWXXM item-by-item readable decode (#1010).

[Corpus: product §F2] [Corpus: product §F9] [Corpus: api] [Corpus: tests §TC-EV061-1010]
UJ-064
"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

REPO = Path(__file__).resolve().parents[4]
GOLDEN_XML = (
    REPO / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "annex3_golden" / "metar_basic.golden.xml"
).read_text(encoding="utf-8")


_INTERNAL_DOC_REF = (
    "[Corpus:",
    "docs/sessions/",
    "docs/feature-list",
    "ADR-",
    "EV-0",
    "S0",
    "TC-",
    "#101",
    "F2",
    "F7",
    "F9",
)


def _assert_no_internal_doc_refs(text: str) -> None:
    for token in _INTERNAL_DOC_REF:
        assert token not in text, f"operator copy must not contain {token!r}: {text!r}"


def _multipart(client: TestClient, path: str, fields: dict[str, str]):
    return client.post(path, json=fields)


def _client() -> TestClient:
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    return TestClient(api_module.app)


def test_tc_ev061_1010_001_validate_iwxxm_item_by_item_decode() -> None:
    """POST /validate on golden IWXXM returns F9-shaped rows, not a raw XML dump."""
    client = _client()
    try:
        response = _multipart(
            client,
            "/api/v1/validate",
            {"iwxxm": GOLDEN_XML, "iwxxm_version": "2025-2"},
        )
        assert response.status_code == 200, response.text[:400]
        payload = response.json()
        values = payload["values"]
        assert values, "validate must list the main values of the document"
        joined = " ".join(item["value"] for item in values)
        explanations = " ".join(item["explanation"] for item in values)
        assert "KJFK" in joined
        assert "<" not in joined
        assert all(word in explanations.lower() for word in ("wind", "temperature")), explanations
        _assert_no_internal_doc_refs(explanations)
    finally:
        api_module.app.dependency_overrides.clear()


def test_readable_decode_helper_edges() -> None:
    """Direct helper coverage: empty, malformed, TAC fallback, CAVOK, nil skip."""
    from src.utilities.iwxxm_readable_decode import readable_decode_from_iwxxm

    assert readable_decode_from_iwxxm("").segments == []
    assert readable_decode_from_iwxxm("not xml").segments == []
    assert readable_decode_from_iwxxm("<not-closed").segments == []

    cavok = (
        '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2">'
        "<iwxxm:observation>"
        '<iwxxm:MeteorologicalAerodromeObservation cloudAndVisibilityOK="true">'
        '<iwxxm:airTemperature uom="Cel" xsi:nil="true"'
        ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"/>'
        "</iwxxm:MeteorologicalAerodromeObservation>"
        "</iwxxm:observation>"
        "</iwxxm:METAR>"
    )
    cavok_rows = readable_decode_from_iwxxm(cavok)
    assert any(s.code == "CAVOK" for s in cavok_rows.segments)

    from src.utilities.iwxxm_readable_decode import (
        _format_measure,
        _href_code,
        _local_name,
        _offsets,
    )

    assert _local_name("foo:bar") == "bar"
    assert _local_name("plain") == "plain"
    assert _href_code("RA") == "RA"
    assert _format_measure("  ", None) == ""
    assert _format_measure("12", "kt") == "12 kt"
    assert _offsets("<a>z</a>", "missing") == (0, 0)
    assert _offsets("abc", "") == (0, 0)

    weather = (
        '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"'
        ' xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:gml="http://www.opengis.net/gml/3.2">'
        "<gml:timePosition>2023-01-01T00:00:00Z</gml:timePosition>"
        '<iwxxm:presentWeather xlink:href="http://codes.wmo.int/49-2/WeatherCausingObscuration/RA"/>'
        '<iwxxm:amount xlink:href="http://codes.wmo.int/49-2/CloudAmountReportedAtAerodrome/SCT"/>'
        '<iwxxm:base uom="[ft_i]">2000</iwxxm:base>'
        '<iwxxm:meanWindDirection uom="deg">090</iwxxm:meanWindDirection>'
        "<iwxxm:designator>&lt;?xml</iwxxm:designator>"
        "</iwxxm:METAR>"
    )
    extra = readable_decode_from_iwxxm(weather)
    codes = [s.code for s in extra.segments]
    assert "RA" in codes
    assert "SCT" in codes or any(c.startswith("SCT") for c in codes)
    assert any("090" in c for c in codes)
    assert "<?xml" not in codes
    assert "Wind 090 deg." in extra.summary or "090" in extra.summary

    amount_only = (
        '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"'
        ' xmlns:xlink="http://www.w3.org/1999/xlink">'
        '<iwxxm:amount xlink:href="http://codes.wmo.int/49-2/CloudAmountReportedAtAerodrome/FEW"/>'
        '<iwxxm:weird xlink:href="http://codes.wmo.int/ZZ"/>'
        "</iwxxm:METAR>"
    )
    amount_rows = readable_decode_from_iwxxm(amount_only)
    amount_codes = [s.code for s in amount_rows.segments]
    assert "FEW" in amount_codes
    assert "ZZ" in amount_codes
