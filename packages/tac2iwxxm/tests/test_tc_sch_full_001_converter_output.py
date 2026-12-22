"""TC-SCH-FULL-001..005: converter output meets the official IWXXM Schematron rules.

A full XSLT2 Schematron engine rejects what the partial engine did not check.
These tests assert the fixed structures directly, so they need no XSLT2 engine:

- Common.BasicReport-3: every ``gml:id`` is ``uuid.<UUID version 4>``.
- Common.Report-1: a translated report has all five translation attributes.
- SpaceWeatherAdvisory rules: code-list members, IWXXM 2023-1 structure.
- VolcanicAshAdvisory-2: IWXXM 2023-1 element names.

Spec: docs/test-plan.csv TC-SCH-FULL-001..005.
[Corpus: product §F6] [Corpus: product §F2] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from iwxxm_validate.xsd import validate_xsd
from tac2iwxxm.gml_ids import uuid_for_gml_id, uuid_gml_ids
from tac2iwxxm.profiles.annex3_emit.swxa import _swxa_analysis_xml, _swxa_phenomena
from tac2iwxxm.profiles.annex3_emit.swxa_region import swxa_region_xml
from tac2iwxxm.slot_builders.swxa import _parse_intensity_regions, parse_swxa

from tac2iwxxm import convert

REPO_ROOT = Path(__file__).resolve().parents[3]
IWXXM_ROOT = REPO_ROOT / "vendor" / "schemas" / "iwxxm"
PRODUCT_BY_PREFIX = {
    "metar": "METAR",
    "speci": "SPECI",
    "taf": "TAF",
    "sigmet": "SIGMET",
    "airmet": "AIRMET",
    "tc-advisory": "TCA",
    "va-advisory": "VAA",
    "spacewx": "SWXA",
    "vona": "VONA",
}
# The assert of Common.BasicReport-3, with the version and variant digits of UUID version 4.
UUID_V4_ID = re.compile(r"uuid\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
GML_ID = re.compile(r'\bgml:id="([^"]*)"')
LOCAL_HREF = re.compile(r'\bxlink:href="#([^"]*)"')
TRANSLATION_ATTRS = (
    "translatedBulletinID",
    "translatedBulletinReceptionTime",
    "translationCentreDesignator",
    "translationCentreName",
    "translationTime",
)
SPACE_WX_LOCATIONS = {
    "2025-2": {"HNH", "MNH", "EQN", "EQS", "MSH", "HSH", "DAYSIDE", "NIGHTSIDE"},
    "2023-1": {"HNH", "MNH", "EQN", "EQS", "MSH", "HSH", "DAYLIGHT_SIDE", "NIGHTSIDE"},
}
METAR = "METAR KJFK 121251Z 18008KT 10SM FEW250 22/12 A3012="
FAILED_METAR = "METAR KJFK 121151Z INVALID 18012KT 9999 FEW020 15/07 Q1013="


def _official_tacs() -> list[tuple[str, Path]]:
    found = [
        (version, path)
        for version in ("2023-1", "2025-2")
        for path in sorted((IWXXM_ROOT / version / "IWXXM" / "examples").glob("*.tac"))
    ]
    assert len(found) > 45, f"official TAC examples missing under {IWXXM_ROOT}"
    return found


def _convert_official(version: str, path: Path) -> str:
    product = next(value for prefix, value in PRODUCT_BY_PREFIX.items() if path.name.startswith(prefix))
    result = convert(path.read_text(encoding="utf-8").strip(), product=product, profile="annex3", iwxxm_version=version)
    assert result.xml, result.issues
    return result.xml


def _example(version: str, name: str) -> str:
    return (IWXXM_ROOT / version / "IWXXM" / "examples" / name).read_text(encoding="utf-8").strip()


def _top_level(xml: str) -> list[str]:
    return re.findall(r"\n {2,4}<iwxxm:(\w+)", xml)


@pytest.mark.parametrize(("version", "path"), _official_tacs(), ids=lambda value: getattr(value, "name", value))
def test_tc_sch_full_001_official_tac_ids_links_and_schema(version: str, path: Path) -> None:
    """TC-SCH-FULL-001: ids are uuid v4 and unique, links resolve, strict XSD passes."""
    xml = _convert_official(version, path)
    ids = GML_ID.findall(xml)
    assert ids
    assert [value for value in ids if UUID_V4_ID.fullmatch(value) is None] == []
    assert len(ids) == len(set(ids))
    assert set(LOCAL_HREF.findall(xml)) <= set(ids)
    assert [issue.message for issue in validate_xsd(xml, version)] == []
    # Common.Report-1: one translation attribute means all five.
    present = [name for name in TRANSLATION_ATTRS if f' {name}="' in xml]
    if present or "translationFailedTAC=" in xml:
        assert present == list(TRANSLATION_ATTRS)
    # SpaceWxLocation members of this release only.
    codes = set(re.findall(r"SpaceWxLocation/(\w+)", xml))
    assert codes <= SPACE_WX_LOCATIONS[version]


def test_tc_sch_full_001_ids_are_stable_and_report_specific() -> None:
    """TC-SCH-FULL-001: the same TAC gives the same XML; another TAC gives other ids."""
    first = convert(METAR, product="METAR", profile="annex3", iwxxm_version="2025-2").xml
    again = convert(METAR, product="METAR", profile="annex3", iwxxm_version="2025-2").xml
    other = convert(METAR.replace("KJFK", "KBOS"), product="METAR", profile="annex3", iwxxm_version="2025-2").xml
    assert first is not None
    assert other is not None
    assert first == again
    assert f'gml:id="{uuid_for_gml_id("t.issue", METAR)}"' in first
    assert set(GML_ID.findall(first)).isdisjoint(GML_ID.findall(other))


def test_tc_sch_full_001_links_follow_their_ids() -> None:
    """TC-SCH-FULL-001: a local link gets the id of its target; other values stay."""
    kept = "uuid.5299e948-f719-4fd2-85fc-20ad96644250"
    source = (
        f'<a gml:id="t.valid"/><b xlink:href="#t.valid"/><c gml:id="{kept}"/><d xlink:href="#{kept}"/>'
        '<e xlink:href="#elsewhere"/><f xlink:href="http://codes.wmo.int/common/nil/missing"/>'
    )
    out = uuid_gml_ids(source, "TAF YUDO")
    renamed = uuid_for_gml_id("t.valid", "TAF YUDO")
    assert UUID_V4_ID.fullmatch(renamed)
    assert f'<a gml:id="{renamed}"/><b xlink:href="#{renamed}"/>' in out
    assert f'<c gml:id="{kept}"/><d xlink:href="#{kept}"/>' in out
    assert '<e xlink:href="#elsewhere"/><f xlink:href="http://codes.wmo.int/common/nil/missing"/>' in out
    assert uuid_gml_ids(out, "TAF YUDO") == out


def test_tc_sch_full_002_failed_report_has_all_translation_attributes() -> None:
    """TC-SCH-FULL-002: a failed report with no heading has the five attributes, in schema order."""
    result = convert(FAILED_METAR, product="METAR", profile="annex3", iwxxm_version="2025-2")
    xml = result.xml or ""
    assert "translationFailedTAC=" in xml
    for name in TRANSLATION_ATTRS:
        assert f' {name}="' in xml, name
    assert ' translatedBulletinID=""' in xml
    assert ' translationCentreDesignator="" translationCentreName=""' in xml
    assert _top_level(xml) == ["issueTime", "aerodrome", "observationTime"]
    assert [issue.message for issue in validate_xsd(xml, "2025-2")] == []


def test_tc_sch_full_002_translation_centre_without_heading_has_all_attributes() -> None:
    """TC-SCH-FULL-002: a converted report with a centre and no heading has the five attributes."""
    result = convert(
        METAR,
        product="METAR",
        profile="annex3",
        iwxxm_version="2025-2",
        emit_translation_centre=True,
        translation_centre_designator="CWAO",
        translation_centre_name="Test translation centre",
    )
    xml = result.xml or ""
    for name in TRANSLATION_ATTRS:
        assert f'{name}="' in xml, name
    assert 'translatedBulletinID=""' in xml
    assert 'translationCentreDesignator="CWAO"' in xml
    assert [issue.message for issue in validate_xsd(xml, "2025-2")] == []


def test_tc_sch_full_003_space_weather_location_follows_the_release() -> None:
    """TC-SCH-FULL-003: DAYSIDE in IWXXM 2025-2, DAYLIGHT_SIDE before; both TAC spellings."""
    new = _example("2025-2", "spacewx-A7-3.tac")
    old = _example("2023-1", "spacewx-A2-5.tac")
    assert "DAYSIDE" in new
    assert "DAYLIGHT SIDE" in old
    for tac in (new, old):
        current = convert(tac, product="SWXA", profile="annex3", iwxxm_version="2025-2").xml or ""
        earlier = convert(tac, product="SWXA", profile="annex3", iwxxm_version="2023-1").xml or ""
        assert "SpaceWxLocation/DAYSIDE" in current
        assert "DAYLIGHT_SIDE" not in current
        assert "SpaceWxLocation/DAYLIGHT_SIDE" in earlier
        assert "SpaceWxLocation/DAYSIDE" not in earlier


def test_tc_sch_full_003_space_weather_coordinate_region() -> None:
    """TC-SCH-FULL-003: a region given by coordinates has a nil indicator, a polygon and a level."""
    tac = _example("2025-2", "spacewx-A7-5.tac")
    ir = parse_swxa(tac)
    group = ir["observation"]["groups"][0]
    assert group["locations"] == []
    assert group["polygon"] == [(80.0, -180.0), (70.0, -75.0), (60.0, 15.0), (70.0, 75.0), (80.0, -180.0)]
    assert group["lower_fl"] == 400
    xml = convert(tac, product="SWXA", profile="annex3", iwxxm_version="2025-2").xml or ""
    assert "SpaceWxLocation/" not in xml
    assert '<iwxxm:locationIndicator xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/inapplicable"/>' in xml
    assert '<aixm:lowerLimit uom="FL">400</aixm:lowerLimit>' in xml
    assert "<aixm:lowerLimitReference>STD</aixm:lowerLimitReference>" in xml
    assert re.search(r"<gml:posList>\s*80 -180\s+70 -75\s+60 15\s+70 75\s+80 -180\s*</gml:posList>", xml)


def test_tc_sch_full_003_space_weather_region_parser() -> None:
    """TC-SCH-FULL-003: only code-list locations are kept; coordinates and levels are not locations."""

    def _group(intensity: str, locations: list[str], **values: object) -> dict[str, object]:
        empty = {"polygon": [], "longitudes": None, "lower_fl": None, "upper_fl": None}
        return {"intensity": intensity, "locations": locations, **empty, **values}

    assert _parse_intensity_regions("MOD HNH HSH E18000 - W18000 ABV FL350") == (
        [_group("MOD", ["HNH", "HSH"], lower_fl=350)],
        [],
    )
    assert _parse_intensity_regions("SEV MNH DAYLIGHT SIDE MOD NIGHTSIDE") == (
        [_group("SEV", ["MNH", "DAYSIDE"]), _group("MOD", ["NIGHTSIDE"])],
        [],
    )
    ring = [(-30.5, -75.5), (-40.0, 10.0), (-50.0, 0.0), (-30.5, -75.5)]
    assert _parse_intensity_regions("SEV S3030 W07530 - S40 E010 - S50 E000") == ([_group("SEV", [], polygon=ring)], [])
    # Two points are not an area.
    assert _parse_intensity_regions("SEV N80 W180 - N70 W075") == ([], ["SEV N80 W180 - N70 W075"])
    assert _parse_intensity_regions("ABV FL350 XXX") == ([], ["ABV FL350 XXX"])
    assert _parse_intensity_regions("MOD") == ([], ["MOD"])


def test_tc_sch_full_004_space_weather_2023_1_structure() -> None:
    """TC-SCH-FULL-004: IWXXM 2023-1 has phenomenon codes and regions in the analysis."""
    tac = _example("2023-1", "spacewx-A2-4.tac")
    ir = parse_swxa(tac)
    assert ir["phenomena"] == ["RADIATION_MOD"]
    assert ir["observation"] is None
    assert [block["horizon_hours"] for block in ir["forecasts"]] == [0, 6, 12, 18, 24]
    xml = convert(tac, product="SWXA", profile="annex3", iwxxm_version="2023-1").xml or ""
    # SpaceWeatherAdvisory-2: these elements exist on an ordinary report.
    assert _top_level(xml) == [
        "issueTime",
        "issuingSpaceWeatherCentre",
        "advisoryNumber",
        "replacedAdvisoryNumber",
        "phenomenon",
        *["analysis"] * 5,
        "remarks",
        "nextAdvisoryTime",
    ]
    assert '<iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/SpaceWxPhenomena/RADIATION_MOD"/>' in xml
    assert "<iwxxm:effect>" not in xml
    assert "intensityAndRegion" not in xml
    assert '<iwxxm:region nilReason="http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"/>' in xml
    assert xml.count('<aixm:lowerLimit uom="FL">350</aixm:lowerLimit>') == 8

    two = parse_swxa(_example("2023-1", "spacewx-A2-3.tac"))
    assert two["phenomena"] == ["HF_COM_MOD", "GNSS_MOD"]


def test_tc_sch_full_004_space_weather_phenomena_for_either_template() -> None:
    """TC-SCH-FULL-004: a 2025 template TAC written as IWXXM 2023-1 joins effect and intensity."""
    tac = _example("2025-2", "spacewx-A7-3.tac")
    xml = convert(tac, product="SWXA", profile="annex3", iwxxm_version="2023-1").xml or ""
    assert "SpaceWxPhenomena/HF_COM_SEV" in xml
    assert "SpaceWxPhenomena/HF_COM_MOD" in xml
    assert [issue.message for issue in validate_xsd(xml, "2023-1")] == []
    assert _swxa_phenomena({"phenomena": ["GNSS_MOD"], "effect": "GNSS"}) == ["GNSS_MOD"]
    assert _swxa_phenomena({"effect": ""}) == []
    assert _swxa_phenomena(
        {"effect": "GNSS", "observation": None, "forecasts": [{"groups": [{"intensity": "MOD"}, {}]}]}
    ) == ["GNSS_MOD"]


def test_tc_sch_full_004_space_weather_analysis_without_regions() -> None:
    """TC-SCH-FULL-004: an analysis with no usable region is nil with reason missing."""
    block = {"time": "2020-11-08T01:00:00Z", "no_swx_exp": False, "groups": [{"intensity": "MOD", "locations": []}]}
    current = _swxa_analysis_xml(block, time_indicator="OBSERVATION", slug="donlon", idx=0)
    earlier = _swxa_analysis_xml(block, time_indicator="FORECAST", slug="donlon", idx=1, iwxxm_version="2023-1")
    assert '<iwxxm:intensityAndRegion nilReason="http://codes.wmo.int/common/nil/missing"/>' in current
    assert '<iwxxm:region nilReason="http://codes.wmo.int/common/nil/missing"/>' in earlier
    band = swxa_region_xml("HNH", slug="donlon", idx=0)
    assert "SpaceWxLocation/HNH" in band
    assert "lowerLimit" not in band


@pytest.mark.parametrize(
    ("version", "name", "elevation", "status"),
    [
        (
            "2023-1",
            "va-advisory-A2-1.tac",
            '<iwxxm:summitElevation uom="m">1536</iwxxm:summitElevation>',
            "IDENTIFIABLE",
        ),
        (
            "2025-2",
            "va-advisory-A7-2.tac",
            '<iwxxm:sourceElevationAMSL uom="m">1536</iwxxm:sourceElevationAMSL>',
            "PROVIDED",
        ),
    ],
)
def test_tc_sch_full_005_volcanic_ash_names_follow_the_release(
    version: str, name: str, elevation: str, status: str
) -> None:
    """TC-SCH-FULL-005: elevation element and observed status are those of the IWXXM release."""
    xml = convert(_example(version, name), product="VAA", profile="annex3", iwxxm_version=version).xml or ""
    assert elevation in xml
    assert re.search(rf'<iwxxm:VolcanicAshObservedOrEstimatedConditions gml:id="[^"]+" status="{status}">', xml)
    # VolcanicAshAdvisory-2: these elements exist on an ordinary report.
    assert set(_top_level(xml)) >= {
        "issueTime",
        "issuingVolcanicAshAdvisoryCentre",
        "volcano",
        "stateOrRegion",
        "advisoryNumber",
        "informationSource",
        "eruptionDetails",
        "observation",
        "forecast",
        "remarks",
        "nextAdvisoryTime",
    }
    assert [issue.message for issue in validate_xsd(xml, version)] == []


@pytest.mark.parametrize("tac", ["METAR TTPP 2112Z 08010KT 9999 FEW020 28/24 Q1012=", "METAR TTPP NIL="])
@pytest.mark.parametrize("version", ["2023-1", "2025-2"])
def test_tc_sch_full_002_failed_metar_shell_is_schema_valid(tac: str, version: str) -> None:
    """TC-SCH-FULL-002: reports that end as a failed shell have aerodrome before observationTime."""
    result = convert(tac, product="METAR", profile="annex3", iwxxm_version=version)
    xml = result.xml or ""
    assert "translationFailedTAC=" in xml
    assert _top_level(xml) == ["issueTime", "aerodrome", "observationTime"]
    assert [issue.message for issue in validate_xsd(xml, version)] == []
