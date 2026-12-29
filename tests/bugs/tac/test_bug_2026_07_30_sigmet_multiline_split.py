"""BUG-2026-07-30 - SIGMET/AIRMET multi-line manual TAC must not be line-split.

WMO ``sigmet-A6-1a-TS`` is two lines (header ``…YUSO-`` + body ``…=``). Line-splitting
gave a second report that failed with ``PARSE_ERROR`` and IWXXM without geometry.
"""

from __future__ import annotations

import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src import api as api_module  # noqa: E402
from src.utilities.security import verify_supabase_token  # noqa: E402

SIGMET_A6_1A_TS = (
    "YUDD SIGMET 2 VALID 101200/101600 YUSO-\n"
    "YUDD SHANLON FIR/UIR OBSC TS FCST S OF N54 AND E OF W012 TOP FL390 MOV E 20KT WKN=\n"
)

AIRMET_A6_1A_TS = (
    "YUDD AIRMET 1 VALID 101200/101600 YUSO-\n"
    "YUDD SHANLON FIR/UIR ISOL TS FCST N OF S50 TOP FL350 MOV E 20KT WKN=\n"
)


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token():
        return {"sub": str(uuid4()), "aud": "test-project"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


@pytest.mark.parametrize(
    ("product", "tac"), [("sigmet", SIGMET_A6_1A_TS), ("airmet", AIRMET_A6_1A_TS)]
)
def test_two_line_bulletin_body_stays_one_report(
    client: TestClient, product: str, tac: str
) -> None:
    response = client.post("/api/v1/convert", json={"tac": tac, "product": product})
    assert response.status_code == 200
    (report,) = response.json()["reports"]
    assert report["tac"] == tac.strip()
    assert "PARSE_ERROR" not in {issue["code"] for issue in report["issues"]}
    xml = report["iwxxm"]
    assert "posList" in xml or "AirspaceVolume" in xml
    assert "WEAKEN" in xml


def test_metar_lines_stay_separate_reports(client: TestClient) -> None:
    response = client.post(
        "/api/v1/convert",
        json={
            "tac": "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015=\n"
            "METAR EGLL 161220Z 09010KT 9999 SCT030 10/05 Q1018=\n",
            "product": "metar",
        },
    )
    assert len(response.json()["reports"]) == 2
