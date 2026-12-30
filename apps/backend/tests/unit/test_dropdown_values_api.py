"""Each value of a dropdown converts in full; a typed value stays and gives a warning.

The lists come from the WMO registers of the repository.
[Corpus: domain] [Corpus: api §convert §lint-tac] [Corpus: tests]
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app
from tac_validate.membership import load_membership_sets

CLIENT = TestClient(app)
REPO = Path(__file__).resolve().parents[4]
LISTS = load_membership_sets()
AREA = "WI N1200 W06000 - N1200 W05800 - N1000 W05800 - N1000 W06000 - N1200 W06000"
FIR = "VALID 241200/241600 TTPP- TTZP PIARCO FIR"
SIGMET = f"TTZP SIGMET 1 {FIR} {{hazard}} {{status}} {AREA} FL250/370 MOV W 10KT {{change}}="
AIRMET = f"TTZP AIRMET 1 {FIR} {{hazard}} FCST {AREA} FL090/150 MOV W 10KT NC="
TAF = "TAF TTPP 241130Z 2412/2512 10012KT 9999 FEW018 {change}="
SWXA = (REPO / "packages/tac-validate/tests/fixtures/accept/swxa_sx1_no_further.tac").read_text(encoding="utf-8")
TCA = (REPO / "packages/tac2iwxxm/tests/fixtures/advisory_lines/tca_darwin_narelle.tac").read_text(encoding="utf-8")
VONA = (REPO / "vendor/schemas/iwxxm/IWXXM/examples/vona-A7-1.tac").read_text(encoding="utf-8")
FIGURES = {"SFC_WIND": " 040/40KT", "SFC_VIS": " 1500M (BR)", "BKN_CLD": " 120/900M", "OVC_CLD": " 270/900M"}


def _sigmet(hazard: str = "SEV TURB", status: str = "FCST", change: str = "NC") -> str:
    return SIGMET.format(hazard=hazard, status=status, change=change)


def _swxa(effect: str = "HF COM", regions: str = "SEV MNH") -> str:
    text = re.sub(r"(SWX EFFECT:\s*).*", rf"\g<1>{effect}", SWXA)
    return re.sub(r"(OBS SWX:\s*\S+) .*", rf"\g<1> {regions}", text)


def _vona(line: str, colour: str) -> str:
    return re.sub(rf"({line} COLOUR CODE:\s*).*", rf"\g<1>{colour}", VONA)


def _listed() -> list[tuple[str, str]]:
    """Return product and report for each value of each dropdown."""
    hazards = ["SEV ICE (FZRA)" if name == "SEV_ICE_FZRA" else name for name in LISTS["sigwx_phenomena"]]
    rows = [("sigmet", _sigmet(name.replace("_", " "))) for name in hazards if name not in {"VA", "TC"}]
    rows += [("sigmet", _sigmet(status=word)) for word in ("OBS", "FCST")]
    rows += [("sigmet", _sigmet(change=word)) for word in ("INTSF", "WKN", "NC")]
    rows += [
        ("airmet", AIRMET.format(hazard=name.replace("_", " ") + FIGURES.get(name, "")))
        for name in LISTS["airwx_phenomena"]
    ]
    rows += [("airmet", AIRMET.format(hazard=f"SFC VIS 1500M ({cause})")) for cause in LISTS["visibility_causes"]]
    rows += [("tca", TCA.replace("WKN", word)) for word in ("INTSF", "WKN", "NC")]
    for name in LISTS["spacewx_phenomena"]:
        effect, strength = name.rsplit("_", 1)
        rows.append(("swxa", _swxa(effect.replace("_", " "), f"{strength} MNH")))
    rows += [("swxa", _swxa(regions=f"SEV {name.replace('_', ' ')}")) for name in LISTS["spacewx_locations"]]
    colours = LISTS["aviation_colours"] | LISTS["aviation_colours_iwxxm"]
    rows += [("vona", _vona(line, name.replace("_", " "))) for line in ("CURRENT", "PREVIOUS") for name in colours]
    rows += [
        ("taf", TAF.format(change=f"{word} {rest}"))
        for word, rest in [
            ("BECMG", "2414/2416 08006KT"),
            ("TEMPO", "2414/2416 4000 SHRA"),
            ("FM241400", "08006KT 9999 FEW018"),
            ("PROB30", "2414/2416 4000 SHRA"),
            ("PROB40", "2414/2416 4000 SHRA"),
            ("PROB30 TEMPO", "2414/2416 4000 SHRA"),
            ("PROB40 TEMPO", "2414/2416 4000 SHRA"),
        ]
    ]
    return sorted(rows)


def _marks(tac: str, issues: list[dict[str, object]]) -> list[tuple[str, str]]:
    return [
        (str(item["severity"]), tac[item["start"] : item["end"]])  # type: ignore[misc]
        for item in issues
        if item["severity"] != "info"
    ]


def _post(path: str, tac: str, product: str) -> dict[str, object]:
    response = CLIENT.post(f"/api/v1/{path}", json={"tac": tac, "product": product})
    assert response.status_code == 200, response.text[:300]
    return response.json()


@pytest.mark.parametrize(("product", "tac"), _listed())
def test_each_listed_value_converts_in_full(product: str, tac: str) -> None:
    """Nothing is left out, and there is no warning while typing or after Convert."""
    assert _marks(tac, _post("lint-tac", tac, product)["issues"]) == []  # type: ignore[arg-type]
    (report,) = _post("convert", tac, product)["reports"]  # type: ignore[misc]
    assert (report["ok"], report["complete"], _marks(tac, report["issues"])) == (True, True, [])


@pytest.mark.parametrize(
    ("product", "tac", "value"),
    [
        ("sigmet", _sigmet("XXX TURB"), "XXX TURB"),
        ("sigmet", _sigmet(change="XX"), "XX"),
        ("airmet", AIRMET.format(hazard="XXX TURB"), "XXX TURB"),
        ("airmet", AIRMET.format(hazard="SFC VIS 1500M (XX)"), "XX"),
        ("swxa", _swxa("XX COM"), "XX COM"),
        ("swxa", _swxa(regions="SEV MNH XXX"), "XXX"),
        ("vona", _vona("CURRENT", "PURPLE"), "PURPLE"),
        ("taf", TAF.format(change="XXXX 2414/2416 4000 SHRA"), "XXXX"),
    ],
)
def test_typed_value_gives_a_warning_on_that_value(product: str, tac: str, value: str) -> None:
    """The text is not changed, no finding is an error, and Convert writes a file."""
    marks = _marks(tac, _post("lint-tac", tac, product)["issues"])  # type: ignore[arg-type]
    assert ("warning", value) in marks
    assert {severity for severity, _ in marks} == {"warning"}
    (report,) = _post("convert", tac, product)["reports"]  # type: ignore[misc]
    assert (report["ok"], report["complete"], report["tac"].strip()) == (True, False, tac.strip())
    assert report["iwxxm"]
