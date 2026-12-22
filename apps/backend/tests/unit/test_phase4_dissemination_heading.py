"""Heading builder and heading check tests (FR-096) [Corpus: tests].

Rules from dissemination-posture §Key Findings 8 and WMO-No. 386: SA/SP for
METAR/SPECI, FT (>= 12 h) / FC for TAF, L-series IWXXM twins, A1A2ii only
from the station default (never guessed).
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from src.routers import dissemination_prep as prep
from src.services.dissemination_prep_db import engine_for_url, prep_engine
from src.services.dissemination_prep_heading import (
    check_heading,
    iwxxm_t1t2,
    report_station,
    report_time,
    tac_t1t2,
    taf_validity_hours,
)
from src.utilities.security import verify_supabase_token

METAR = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="
SPECI = "SPECI TTPP 111820Z 09020G35KT 3000 TSRA FEW015CB 27/24 Q1012="
TAF_LONG = "TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020="
TAF_SHORT = "TAF TTPP 111700Z 1118/1203 09012KT 9999 SCT020="


@pytest.fixture
def engine() -> Iterator[Engine]:
    eng = engine_for_url(None)
    yield eng
    eng.dispose()


@pytest.fixture
def api(engine: Engine) -> TestClient:
    app = FastAPI()
    app.include_router(prep.router)
    app.dependency_overrides[prep_engine] = lambda: engine
    app.dependency_overrides[verify_supabase_token] = lambda: {"sub": "user-a"}
    return TestClient(app)


def _defaults(api: TestClient, icao: str = "TTPP", **values: str) -> None:
    body = {"metar_ttaaii": "SATD31", "taf_ttaaii": "FTTD31", "cccc": "TTPP", **values}
    assert api.patch(f"/api/v1/dissemination/station-defaults/{icao}", json=body).status_code == 200


def _build(api: TestClient, *reports: tuple[str, str], override: str | None = None) -> dict[str, object]:
    body: dict[str, object] = {"reports": [{"product": p, "tac": t} for p, t in reports]}
    if override is not None:
        body["station_override"] = override
    response = api.post("/api/v1/dissemination/heading", json=body)
    assert response.status_code == 200, response.text
    return dict(response.json())


def test_metar_with_defaults_is_complete(api: TestClient) -> None:
    _defaults(api)
    body = _build(api, ("METAR", METAR))
    assert body["station"] == "TTPP"
    assert (body["t1t2"], body["a1a2"], body["ii"], body["cccc"], body["yygggg"]) == (
        "SA",
        "TD",
        "31",
        "TTPP",
        "111800",
    )
    assert body["bbb"] is None
    assert body["iwxxm_t1t2"] == "LA"
    assert body["heading_tac"] == "SATD31 TTPP 111800"
    assert body["heading_iwxxm"] == "LATD31 TTPP 111800"
    assert body["auto"] == ["t1t2", "a1a2", "ii", "cccc", "yygggg"]
    assert body["missing"] == []


def test_speci_uses_sp_and_lp(api: TestClient) -> None:
    _defaults(api)
    body = _build(api, ("SPECI", SPECI))
    assert body["heading_tac"] == "SPTD31 TTPP 111820"
    assert body["heading_iwxxm"] == "LPTD31 TTPP 111820"


def test_long_taf_is_ft_and_lt(api: TestClient) -> None:
    _defaults(api)
    body = _build(api, ("TAF", TAF_LONG), ("METAR", METAR))
    assert body["heading_tac"] == "FTTD31 TTPP 111700"
    assert body["heading_iwxxm"] == "LTTD31 TTPP 111700"


def test_short_taf_is_fc_and_lc(api: TestClient) -> None:
    _defaults(api, taf_ttaaii="FCTD32")
    body = _build(api, ("TAF", TAF_SHORT))
    assert body["t1t2"] == "FC"
    assert body["ii"] == "32"
    assert body["heading_iwxxm"] == "LCTD32 TTPP 111700"


def test_missing_defaults_never_guess_the_area(api: TestClient) -> None:
    body = _build(api, ("METAR", METAR))
    assert body["a1a2"] is None
    assert body["ii"] is None
    assert body["cccc"] == "TTPP"
    assert body["missing"] == ["a1a2", "ii"]
    assert body["heading_tac"] is None
    assert body["heading_iwxxm"] is None


def test_default_cccc_wins_over_station(api: TestClient) -> None:
    _defaults(api, "TBPB", cccc="TTPP")
    body = _build(api, ("METAR", METAR.replace("TTPP", "TBPB")))
    assert body["heading_tac"] == "SATD31 TTPP 111800"


def test_default_without_cccc_falls_back_to_station(api: TestClient) -> None:
    api.patch("/api/v1/dissemination/station-defaults/TBPB", json={"metar_ttaaii": "SABB01"})
    body = _build(api, ("METAR", METAR.replace("TTPP", "TBPB")))
    assert body["heading_tac"] == "SABB01 TBPB 111800"
    assert body["missing"] == []


def test_station_override_uses_its_default(api: TestClient) -> None:
    _defaults(api, "TKPK", metar_ttaaii="SAKP01", cccc="TKPK")
    body = _build(api, ("METAR", METAR), override="tkpk")
    assert body["station"] == "TKPK"
    assert body["heading_tac"] == "SAKP01 TKPK 111800"


def test_unknown_station_and_time_are_missing(api: TestClient) -> None:
    body = _build(api, ("METAR", "NIL="))
    assert body["station"] is None
    assert body["cccc"] is None
    assert body["yygggg"] is None
    assert body["missing"] == ["a1a2", "ii", "cccc", "yygggg"]


def test_taf_without_validity_misses_t1t2(api: TestClient) -> None:
    _defaults(api)
    body = _build(api, ("TAF", "TAF TTPP 111700Z NIL="))
    assert body["t1t2"] is None
    assert body["iwxxm_t1t2"] is None
    assert body["missing"] == ["t1t2"]
    assert body["heading_tac"] is None


def test_station_with_digit_cannot_be_originator(api: TestClient) -> None:
    api.patch("/api/v1/dissemination/station-defaults/K10U", json={"metar_ttaaii": "SAUS70"})
    body = _build(api, ("METAR", "METAR K10U 111800Z AUTO 00000KT 10SM CLR 20/10 A3000="))
    assert body["cccc"] == "K10U"
    assert body["heading_tac"] is None


@pytest.mark.parametrize(
    "body",
    [
        {"reports": []},
        {"reports": [{"product": "METAR", "tac": "x"}] * 21},
        {"reports": [{"product": "SIGMET", "tac": "x"}]},
        {"reports": [{"product": "METAR", "tac": ""}]},
        {"reports": [{"product": "METAR", "tac": "x" * 4001}]},
        {"reports": [{"product": "METAR", "tac": "METAR\x00TTPP"}]},
        {"reports": [{"product": "METAR", "tac": METAR}], "station_override": "T1"},
        {"reports": [{"product": "METAR", "tac": METAR}], "extra": True},
    ],
)
def test_heading_rejects_bad_input(api: TestClient, body: dict[str, object]) -> None:
    assert api.post("/api/v1/dissemination/heading", json=body).status_code == 422


def test_heading_accepts_multiline_tac(api: TestClient) -> None:
    _defaults(api)
    body = _build(api, ("TAF", "TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020\r\n\tBECMG 1200/1202 12005KT="))
    assert body["t1t2"] == "FT"


def test_heading_body_limit_is_64kb(api: TestClient) -> None:
    reports = [{"product": "METAR", "tac": "x" * 4000}] * 17
    assert api.post("/api/v1/dissemination/heading", json={"reports": reports}).status_code == 413


@pytest.mark.parametrize(
    ("tac", "hours"),
    [
        ("TAF TTPP 111700Z 1118/1218", 24),
        ("TAF TTPP 111700Z 1118/1124", 6),
        ("TAF TTPP 111700Z 1112/1200", 12),
        ("TAF TTPP 301700Z 3018/0118", 24),
        ("TAF TTPP 111700Z", None),
    ],
)
def test_taf_validity_hours(tac: str, hours: int | None) -> None:
    assert taf_validity_hours(tac) == hours


def test_report_parsing_helpers() -> None:
    assert report_station("metar cor ttpp 111800Z") == "TTPP"
    assert report_station("TAF AMD TTPP 111700Z 1118/1218") == "TTPP"
    assert report_station("TTPP 111800Z") == "TTPP"
    assert report_station("?") is None
    assert report_time("SPECI TTPP 111820Z") == "111820"
    assert report_time("TTPP NIL") is None
    assert tac_t1t2("METAR", "") == "SA"
    assert tac_t1t2("SPECI", "") == "SP"
    assert tac_t1t2("TAF", "1118/1200") == "FC"
    assert iwxxm_t1t2(None) is None
    assert iwxxm_t1t2("ZZ") is None
    assert iwxxm_t1t2("FT") == "LT"


def test_check_valid_heading(api: TestClient) -> None:
    body = {"t1t2": "sa", "a1a2": "td", "ii": "31", "cccc": "ttpp", "yygggg": "111800", "bbb": "cca"}
    result = api.post("/api/v1/dissemination/heading/check", json=body).json()
    assert result["valid"] is True
    assert result["errors"] == {}
    assert result["fields"]["bbb"] == "CCA"
    assert result["heading_tac"] == "SATD31 TTPP 111800 CCA"
    assert result["heading_iwxxm"] == "LATD31 TTPP 111800 CCA"


def test_check_empty_bbb_is_fine() -> None:
    result = check_heading({"t1t2": "FT", "a1a2": "TD", "ii": "01", "cccc": "TTPP", "yygggg": "010000", "bbb": " "})
    assert result["valid"] is True
    assert result["heading_tac"] == "FTTD01 TTPP 010000"


def test_check_reports_every_missing_field() -> None:
    result = check_heading({})
    assert result["valid"] is False
    assert result["errors"] == dict.fromkeys(("t1t2", "a1a2", "ii", "cccc", "yygggg"), "Fill in this field.")
    assert result["heading_tac"] is None


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("t1t2", "S1"),
        ("t1t2", "ZZ"),
        ("t1t2", "SAT"),
        ("a1a2", "T1"),
        ("ii", "00"),
        ("ii", "1"),
        ("ii", "AB"),
        ("cccc", "TTP"),
        ("yygggg", "11180"),
        ("yygggg", "001800"),
        ("yygggg", "321800"),
        ("yygggg", "112400"),
        ("yygggg", "111860"),
        ("bbb", "RRY"),
        ("bbb", "XXA"),
        ("bbb", "CC"),
    ],
)
def test_check_field_errors(api: TestClient, field: str, value: str) -> None:
    body = {"t1t2": "SA", "a1a2": "TD", "ii": "31", "cccc": "TTPP", "yygggg": "111800", field: value}
    result = api.post("/api/v1/dissemination/heading/check", json=body).json()
    assert result["valid"] is False
    assert list(result["errors"]) == [field]
    assert result["heading_tac"] is None


def test_check_rejects_oversized_fields(api: TestClient) -> None:
    assert api.post("/api/v1/dissemination/heading/check", json={"t1t2": "x" * 9}).status_code == 422
