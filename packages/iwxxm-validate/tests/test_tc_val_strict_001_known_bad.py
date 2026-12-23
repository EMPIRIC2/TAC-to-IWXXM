"""TC-VAL-STRICT-001..006: XSD and Schematron reject known-bad IWXXM.

Each broken file is an official WMO example with one planted fault, and the
test requires the exact error. Valid official examples must pass.

Spec: docs/test-plan.csv TC-VAL-STRICT-001..006, TC-VAL-SAXON-005, TC-VAL-SAXON-006.
[Corpus: product §F2] [Corpus: product §F13] [Corpus: tests]
"""

from __future__ import annotations

import importlib
import re
from pathlib import Path

import pytest
from iwxxm_validate import rust_available, validate, validate_iwxxm
from iwxxm_validate.xsd import clear_xsd_cache, local_schema_path, validate_xsd

REPO_ROOT = Path(__file__).resolve().parents[3]
IWXXM_ROOT = REPO_ROOT / "vendor" / "schemas" / "iwxxm"
EXAMPLES_2025_2 = IWXXM_ROOT / "2025-2" / "IWXXM" / "examples"
SKIP_CODES = {"SCHEMA_IMPORT_WARNING", "SCHEMATRON_SKIPPED", "XSD_SKIPPED"}


def _official_examples() -> list[tuple[str, Path]]:
    found = [
        (version, path)
        for version in ("2023-1", "2025-2", "3.0.0")
        for path in sorted((IWXXM_ROOT / version).rglob("examples/*.xml"))
    ]
    assert len(found) > 60, f"official examples missing under {IWXXM_ROOT}"
    return found


@pytest.fixture(scope="module")
def metar_xml() -> str:
    return (EXAMPLES_2025_2 / "metar-A3-1.xml").read_text(encoding="utf-8")


def _swap(xml: str, pattern: str, replacement: str) -> str:
    changed, count = re.subn(pattern, replacement, xml, count=1, flags=re.DOTALL)
    assert count == 1, f"fixture no longer has {pattern!r}"
    return changed


XSD_FAULTS = {
    "unknown-element": (
        r"<iwxxm:airTemperature([^>]*)>([^<]*)</iwxxm:airTemperature>",
        r"<iwxxm:bogus\1>\2</iwxxm:bogus>",
        "bogus': This element is not expected",
    ),
    "wrong-type": (
        r"(<iwxxm:airTemperature[^>]*>)[^<]*<",
        r"\1notanumber<",
        "'notanumber' is not a valid value of the atomic type 'xs:double'",
    ),
    "missing-required": (
        r"<iwxxm:issueTime>.*?</iwxxm:issueTime>",
        "",
        "aerodrome': This element is not expected",
    ),
}


@pytest.mark.parametrize("fault", sorted(XSD_FAULTS))
def test_tc_val_strict_001_xsd_rejects_known_bad(metar_xml: str, fault: str) -> None:
    """TC-VAL-STRICT-001: one planted XSD fault gives one exact XSD error."""
    pattern, replacement, message = XSD_FAULTS[fault]
    report = validate_iwxxm(_swap(metar_xml, pattern, replacement), iwxxm_version="2025-2", levels=("xsd",))
    errors = [issue for issue in report.issues if issue.severity == "error"]
    assert report.ok is False
    assert [issue.code for issue in errors] == ["XSD_VALIDATION_ERROR"]
    assert message in errors[0].message
    assert errors[0].layer == "xsd"


@pytest.mark.parametrize(("version", "path"), _official_examples(), ids=lambda value: getattr(value, "name", value))
def test_tc_val_strict_002_official_examples_pass_xsd(version: str, path: Path) -> None:
    """TC-VAL-STRICT-002: every official example passes strict XSD with no skip."""
    assert validate_xsd(path.read_text(encoding="utf-8"), version) == []


SCHEMATRON_FAULTS = {
    "visibility-unit": (
        r'(<iwxxm:prevailingVisibility[^>]*uom=")m"',
        r'\1ft"',
        "METAR_SPECI.AerodromeHorizontalVisibility-3",
    ),
    "temperature-unit": (
        r'(<iwxxm:airTemperature[^>]*uom=")Cel"',
        r'\1K"',
        "METAR_SPECI.MeteorologicalAerodromeObservation-3",
    ),
    "wind-unit": (
        r'(<iwxxm:meanWindSpeed[^>]*uom=")[^"]*"',
        r'\1furlong"',
        "METAR_SPECI.AerodromeSurfaceWind-6",
    ),
}


# Faults that only a full XSLT2 engine finds. The Rust fallback does not evaluate these rules.
SAXON_ONLY_FAULTS = {
    "non-operational-no-reason": (
        r'permissibleUsage="OPERATIONAL"',
        'permissibleUsage="NON-OPERATIONAL"',
        "Common.BasicReport-1",
    ),
    "code-list-member": (
        r"CloudAmountReportedAtAerodrome/SCT",
        "CloudAmountReportedAtAerodrome/BOGUS",
        "Common.CloudLayer.amount",
    ),
}
UNEVALUATED = "SCHEMATRON_XPATH_UNSUPPORTED"


def _require_rust() -> None:
    if not rust_available():
        pytest.skip("iwxxm_validate._rust not built (make build-iwxxm-validate-native)")


@pytest.fixture(params=["saxon", "rust"])
def engine(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> str:
    """Run a case on Saxon and on the Rust fallback (Saxon switched off)."""
    if request.param == "rust":
        _require_rust()
        monkeypatch.setattr(importlib.import_module("iwxxm_validate.validate_iwxxm"), "saxon_available", lambda: False)
    return str(request.param)


@pytest.mark.parametrize("fault", sorted(SCHEMATRON_FAULTS))
def test_tc_val_strict_003_schematron_rejects_known_bad(metar_xml: str, fault: str, engine: str) -> None:
    """TC-VAL-STRICT-003: one planted rule fault names the exact Schematron rule, on either engine."""
    pattern, replacement, rule = SCHEMATRON_FAULTS[fault]
    report = validate_iwxxm(_swap(metar_xml, pattern, replacement), iwxxm_version="2025-2", levels=("schematron",))
    errors = [issue for issue in report.issues if issue.severity == "error"]
    assert report.ok is False
    assert len(errors) == 1
    assert errors[0].code == rule
    assert errors[0].message.startswith(rule)
    assert errors[0].layer == "schematron"
    assert (errors[0].location or "").startswith("/METAR[1]") is (engine == "saxon")


@pytest.mark.parametrize("fault", sorted(SAXON_ONLY_FAULTS))
def test_tc_val_saxon_005_saxon_rejects_what_rust_cannot_check(metar_xml: str, fault: str) -> None:
    """TC-VAL-SAXON-005: a missing usage reason and a bad code-list link are rejected with the rule named."""
    pattern, replacement, rule = SAXON_ONLY_FAULTS[fault]
    report = validate_iwxxm(_swap(metar_xml, pattern, replacement), iwxxm_version="2025-2")
    errors = [issue for issue in report.issues if issue.severity == "error"]
    assert report.ok is False
    assert [(issue.code, issue.layer) for issue in errors] == [(rule, "schematron")]
    assert UNEVALUATED not in {issue.code for issue in report.issues}


@pytest.mark.parametrize("fault", sorted(SAXON_ONLY_FAULTS))
def test_tc_val_saxon_005_rust_fallback_says_what_it_did_not_check(
    metar_xml: str,
    fault: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """TC-VAL-SAXON-005: with no Saxon the same fault passes, and the report names unevaluated rules."""
    _require_rust()
    monkeypatch.setattr(importlib.import_module("iwxxm_validate.validate_iwxxm"), "saxon_available", lambda: False)
    pattern, replacement, _rule = SAXON_ONLY_FAULTS[fault]
    report = validate_iwxxm(_swap(metar_xml, pattern, replacement), iwxxm_version="2025-2")
    assert report.ok is True
    assert UNEVALUATED in {issue.code for issue in report.issues}


@pytest.mark.parametrize(
    ("version", "path"),
    [case for case in _official_examples() if case[0] != "3.0.0"],
    ids=lambda value: getattr(value, "name", value),
)
def test_tc_val_saxon_006_official_examples_pass_with_every_rule_evaluated(version: str, path: Path) -> None:
    """TC-VAL-SAXON-006: every official 2023-1 and 2025-2 example passes with no issue at all."""
    report = validate_iwxxm(path.read_text(encoding="utf-8"), iwxxm_version=version)
    assert report.ok is True
    assert report.issues == []


@pytest.mark.parametrize(
    "path",
    [case[1] for case in _official_examples() if case[0] == "3.0.0"],
    ids=lambda value: value.name,
)
def test_tc_val_saxon_006_official_3_0_examples_pass_schematron(path: Path) -> None:
    """TC-VAL-SAXON-006: IWXXM 3.0.0 examples pass every rule, read against the 2021-2 code lists (D-035)."""
    from iwxxm_validate.schematron_saxon import validate_schematron_saxon

    assert validate_schematron_saxon(path.read_text(encoding="utf-8"), "3.0.0") == []


def test_tc_val_strict_004_good_file_runs_both_checks(metar_xml: str, engine: str) -> None:
    """TC-VAL-STRICT-004: a valid file passes with no "skipped" code from either check, on either engine."""
    report = validate_iwxxm(metar_xml, iwxxm_version="2025-2")
    assert (UNEVALUATED in {issue.code for issue in report.issues}) is (engine == "rust")
    assert report.ok is True
    assert {issue.code for issue in report.issues} & SKIP_CODES == set()
    assert [issue for issue in report.issues if issue.severity == "error"] == []


def test_tc_val_strict_005_xsd_stays_strict_without_rust(
    metar_xml: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """TC-VAL-STRICT-005: with no Saxon and no Rust XSD still rejects; Schematron reports its skip."""
    import importlib

    module = importlib.import_module("iwxxm_validate.validate_iwxxm")
    monkeypatch.setattr(module, "saxon_available", lambda: False)
    monkeypatch.setattr("iwxxm_validate.schematron.saxon_available", lambda: False)
    monkeypatch.setattr(module, "rust_available", lambda: False)
    pattern, replacement, message = XSD_FAULTS["wrong-type"]
    bad = module.validate_iwxxm(_swap(metar_xml, pattern, replacement), iwxxm_version="2025-2")
    assert bad.ok is False
    assert message in bad.issues[0].message

    good = module.validate_iwxxm(metar_xml, iwxxm_version="2025-2", levels=("wellformed", "xsd", "schematron"))
    assert good.ok is True
    assert [issue.code for issue in good.issues] == ["SCHEMATRON_SKIPPED"]

    xsd_only = module.validate_iwxxm(metar_xml, iwxxm_version="2025-2", levels=("wellformed", "xsd"))
    assert xsd_only.issues == []


def test_tc_val_strict_005_lxml_validate_is_strict_too(metar_xml: str) -> None:
    """TC-VAL-STRICT-005: the lxml ``validate()`` entry (worker path) rejects the same fault."""
    pattern, replacement, message = XSD_FAULTS["unknown-element"]
    report = validate(_swap(metar_xml, pattern, replacement), iwxxm_version="2025-2", levels=("xsd",))
    assert report.ok is False
    assert message in report.issues[0].message


def test_tc_val_strict_006_imports_resolve_to_local_copies(tmp_path: Path) -> None:
    """TC-VAL-STRICT-006: imported schemas come from local copies, never the network."""
    entry_dir = IWXXM_ROOT / "2025-2" / "IWXXM"
    gml = local_schema_path("http://schemas.opengis.net/gml/3.2.1/gml.xsd", entry_dir)
    assert gml is not None
    assert gml.is_file()
    assert "externalSchema" in gml.parts
    pinned = local_schema_path("http://schemas.wmo.int/iwxxm/2025-2/iwxxm.xsd", entry_dir)
    assert pinned == entry_dir / "iwxxm.xsd"
    # Known remote host with no local copy, a pin file that is absent, and a relative path.
    assert local_schema_path("http://schemas.opengis.net/none/missing.xsd", entry_dir) is None
    assert local_schema_path("http://schemas.wmo.int/iwxxm/2025-2/missing.xsd", entry_dir) is None
    assert local_schema_path("http://schemas.wmo.int/iwxxm/2025-2", entry_dir) is None
    assert local_schema_path("common.xsd", entry_dir) is None
    assert local_schema_path("https://example.org/other.xsd", tmp_path) is None


def test_tc_val_strict_006_bulletin_uses_collect_schema() -> None:
    """TC-VAL-STRICT-006: a bulletin (``collect``) file validates against the collect entry schema."""
    clear_xsd_cache()
    bulletin = (EXAMPLES_2025_2 / "metar-NIL-collect.xml").read_text(encoding="utf-8")
    assert validate_xsd(bulletin, "2025-2") == []
    broken = bulletin.replace("<collect:bulletinIdentifier>", "<collect:bogus>", 1).replace(
        "</collect:bulletinIdentifier>", "</collect:bogus>", 1
    )
    assert broken != bulletin
    codes = [issue.code for issue in validate_xsd(broken, "2025-2")]
    assert codes
    assert set(codes) == {"XSD_VALIDATION_ERROR"}


US_ADDENDUM = (
    '<iwxxm:extension><iwxxm-us:Addendum xmlns:iwxxm-us="http://www.weather.gov/iwxxm-us/3.0">'
    "<iwxxm-us:bogus>1</iwxxm-us:bogus></iwxxm-us:Addendum></iwxxm:extension>"
)


def test_tc_val_strict_006_us_profile_loads_the_us_extension_schema(metar_xml: str) -> None:
    """TC-VAL-STRICT-006: IWXXM-US elements are declared for ``iwxxm_us`` and unknown without it."""
    clear_xsd_cache()
    assert validate_xsd(metar_xml, "2025-2", profile="iwxxm_us") == []
    with_us = _swap(metar_xml, r"(</iwxxm:METAR>)", US_ADDENDUM.replace("\\", "\\\\") + r"\1")
    us = validate_xsd(with_us, "2025-2", profile="iwxxm_us")
    assert [issue.code for issue in us] == ["XSD_VALIDATION_ERROR"]
    assert "bogus" in us[0].message
    annex3 = validate_xsd(with_us, "2025-2")
    assert "No matching global element declaration" in annex3[0].message


def test_tc_val_strict_006_pin_lookup_falls_back_to_the_version_folder(tmp_path: Path) -> None:
    """TC-VAL-STRICT-006: a pinned IWXXM location resolves from any entry folder; an unknown pin does not."""
    found = local_schema_path("http://schemas.wmo.int/iwxxm/2025-2/iwxxm.xsd", tmp_path)
    assert found is not None
    assert found.is_file()
    assert found.parts[-3:] == ("2025-2", "IWXXM", "iwxxm.xsd")
    assert local_schema_path("http://schemas.wmo.int/iwxxm/1999-9/iwxxm.xsd", tmp_path) is None
    assert local_schema_path("http://schemas.wmo.int/iwxxm/2025-2/absent.xsd", tmp_path) is None


def test_tc_val_strict_006_include_form_when_iwxxm_has_no_namespace(tmp_path: Path) -> None:
    """TC-VAL-STRICT-006: the joined US schema includes an IWXXM entry that has no target namespace."""
    from iwxxm_validate.xsd import _us_entry_schema

    plain = tmp_path / "plain.xsd"
    plain.write_text('<schema xmlns="http://www.w3.org/2001/XMLSchema"/>', encoding="utf-8")
    us_dir = tmp_path / "us"
    us_dir.mkdir()
    entry = _us_entry_schema(str(plain), str(us_dir))
    text = entry.read_text(encoding="utf-8")
    assert f'<include schemaLocation="{plain.as_uri()}"/>' in text
    assert 'schemaLocation="iwxxm-us.xsd"' in text


def test_tc_val_strict_005_missing_schematron_file_is_an_error_on_saxon(
    metar_xml: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """TC-VAL-STRICT-005: Saxon reports a missing Schematron file as an error, not a pass."""
    from iwxxm_validate import schematron_saxon

    def missing(_version: str) -> Path:
        raise FileNotFoundError("no sch")

    schematron_saxon.clear_saxon_cache()
    monkeypatch.setattr(schematron_saxon, "schematron_path", missing)
    issues = schematron_saxon.validate_schematron_saxon(metar_xml, "2025-2")
    schematron_saxon.clear_saxon_cache()
    assert [(issue.severity, issue.code) for issue in issues] == [("error", "SCHEMATRON_NOT_FOUND")]


def test_tc_val_strict_005_missing_schematron_file_is_an_error(
    metar_xml: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """TC-VAL-STRICT-005: a missing Schematron file is reported as an error, not skipped."""
    import importlib

    module = importlib.import_module("iwxxm_validate.validate_iwxxm")
    monkeypatch.setattr(module, "saxon_available", lambda: False)
    monkeypatch.setattr(module, "rust_available", lambda: True)
    monkeypatch.setattr(module, "rust_module", lambda: object())

    def missing(_version: str) -> Path:
        raise FileNotFoundError("no sch")

    monkeypatch.setattr(module, "schematron_path", missing)
    report = module.validate_iwxxm(metar_xml, iwxxm_version="2025-2")
    assert report.ok is False
    assert [issue.code for issue in report.issues] == ["SCHEMA_NOT_AVAILABLE"]
