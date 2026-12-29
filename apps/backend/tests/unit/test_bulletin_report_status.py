"""A correction in the bulletin heading reaches the IWXXM of every product.

The per-product quality scripts (``scripts/ci/run_*_quality.sh``) pick their row with ``-k``.

[Corpus: fr FR-071 FR-105] [Corpus: tests TC-API-002 TC-F6-030]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src.api import app

BULLETINS = {
    "speci": """\
SPUS31 KZNY 121230 CCA
SPECI KJFK 121225Z 18008KT 10SM FEW250 22/14 A3012=
""",
    "taf": """\
FCUS31 KJFK 121200 CCA
TAF KJFK 121130Z 1212/1312 18010KT P6SM FEW050=
""",
    "sigmet": """\
WSUK31 EGRR 121200 CCA
YUDD SIGMET 2 VALID 101200/101600 YUSO-
YUDD SHANLON FIR/UIR OBSC TS FCST S OF N54 AND E OF W012 TOP FL390 MOV E 20KT WKN=
""",
    "va_sigmet": """\
WVUK31 EGRR 121200 CCA
EGGX SIGMET 4 VALID 251600/252000 EGRR-
EGGX SHANWICK OCEANIC FIR VA ERUPTION MT HEKLA PSN N6359 W01940
VA CLD OBS AT 1600Z WI N6000 W01150 - N5900 W01300 - N6000 W01600 - N6000 W01150 SFC/FL550 NC=
""",
    "tc_sigmet": """\
WCUK31 EGRR 121200 CCA
YUCC SIGMET 3 VALID 251600/252200 YUDO-
YUCC AMSWELL FIR TC GLORIA PSN N2706 W07306 CB OBS AT 1600Z WI 250NM OF TC CENTRE TOP FL500 NC
FCST AT 2200Z TC CENTRE PSN N2740 W07345=
""",
    "airmet": """\
WAUK31 EGRR 121200 CCA
YUDD AIRMET 1 VALID 151520/151800 YUSO-
YUDD SHANLON FIR ISOL TS OBS N OF S50 TOP ABV FL100 STNR WKN=
""",
    "vaa": """\
FVFE01 RJTD 121200 CCA
VA ADVISORY
DTG:                        20240923/0130Z
VAAC:                       TOKYO
VOLCANO:                    KARYMSKY 1000-13
PSN:                        N5403 E15927
AREA:                       RUSSIA
SOURCE ELEV:                1536M AMSL
ADVISORY NR:                2024/4
INFO SOURCE:                HIMAWARI-8 KVERT KEMSD
ERUPTION DETAILS:           ERUPTION AT 20240923/0000Z FL300 REPORTED
OBS VA DTG:                 23/0100Z
OBS VA CLD:                 FL250/300 N5400 E15930 - N5400 E16100 - N5300 E15945 MOV SE 20KT
FCST VA CLD +6 HR:          23/0700Z NO VA EXP
RMK:                        NIL
NXT ADVISORY:               20240923/0730Z
=
""",
    "tca": """\
FKAU01 ADRM 121200 CCA
TC ADVISORY
DTG:                        20040925/1900Z
TCAC:                       YUFO
TC:                         GLORIA
ADVISORY NR:                2004/13
OBS PSN:                    25/1800Z N2706 W07306
CB:                         WI 250NM OF TC CENTRE TOP FL500
MOV:                        NW 20KMH
INTST CHANGE:               INTSF
C:                          965HPA
MAX WIND:                   22MPS
FCST PSN +6 HR:             25/2200Z N2748 W07350
FCST MAX WIND +6 HR:        22MPS
RMK:                        NIL
NXT MSG:                    20040925/2000Z
=
""",
}


@pytest.mark.parametrize("name", BULLETINS)
def test_heading_correction_sets_report_status(name: str) -> None:
    response = TestClient(app).post(
        "/api/v1/convert",
        json={"tac": BULLETINS[name], "product": name.removeprefix("va_").removeprefix("tc_"), "date": "2026-10-12"},
    )

    assert response.status_code == 200, response.text[:500]
    (report,) = response.json()["reports"]
    assert report["iwxxm"], report["issues"]
    assert 'reportStatus="CORRECTION"' in report["iwxxm"]
