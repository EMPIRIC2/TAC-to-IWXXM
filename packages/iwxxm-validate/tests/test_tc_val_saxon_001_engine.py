"""TC-VAL-SAXON-001..004: the Saxon Schematron engine is safe and never passes by accident.

Spec: docs/test-plan.csv TC-VAL-SAXON-001..004.
[Corpus: product §F2] [Corpus: product §F13] [Corpus: tech-spec] [Corpus: tests]
"""

from __future__ import annotations

import re
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

import pytest
from iwxxm_validate import schematron_saxon, validate, validate_iwxxm
from iwxxm_validate.paths import version_dir
from iwxxm_validate.schematron import validate_schematron
from iwxxm_validate.schematron_saxon import validate_schematron_saxon

REPO_ROOT = Path(__file__).resolve().parents[3]
RULES_2025_2 = REPO_ROOT / "vendor" / "schemas" / "iwxxm" / "2025-2" / "IWXXM"
METAR = RULES_2025_2 / "examples" / "metar-A3-1.xml"
SCH = """<?xml version="1.0"?>
<sch:schema xmlns:sch="http://purl.oclc.org/dsdl/schematron" queryBinding="xslt2">
  <sch:ns prefix="rdf" uri="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/>
  <sch:pattern id="Test.Named">
    <sch:rule context="/r">
      <sch:assert test="@ok = 'yes'">Test.Named: ok must be yes</sch:assert>
      <sch:report test="@note">note is set</sch:report>
      <sch:assert test="@ok = document('codes.wmo.int-common-nil.rdf')/rdf:RDF/@none or true()">local list</sch:assert>
      <sch:assert test="@x = document('http://example.invalid/absent-list.rdf')/*/@y">never run</sch:assert>
    </sch:rule>
  </sch:pattern>
  <sch:pattern>
    <sch:rule context="/r">
      <sch:assert test="not(@bad)"/>
    </sch:rule>
  </sch:pattern>
</sch:schema>
"""


@pytest.fixture
def metar_xml() -> str:
    return METAR.read_text(encoding="utf-8")


@pytest.fixture
def test_rules(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    """Point the engine at a small rule file under a release name that has no folder."""
    sch = tmp_path / "iwxxm.sch"
    sch.write_text(SCH, encoding="utf-8")
    schematron_saxon.clear_saxon_cache()
    monkeypatch.setattr(schematron_saxon, "schematron_path", lambda _version: sch)
    yield "test-rules"
    schematron_saxon.clear_saxon_cache()


def test_tc_val_saxon_001_failed_assert_report_and_unevaluated_rule(test_rules: str) -> None:
    """TC-VAL-SAXON-001: a failed assert is an error with its pattern id; a rule with no local code list is named."""
    issues = validate_schematron_saxon('<r ok="no" note="n" bad="1"/>', test_rules)
    assert [(issue.severity, issue.code, issue.message, issue.location) for issue in issues] == [
        ("error", "Test.Named", "Test.Named: ok must be yes", "/r[1]"),
        ("warning", "SCHEMATRON_REPORT", "note is set", "/r[1]"),
        ("error", "SCHEMATRON_ASSERT", "Schematron assert failed", "/r[1]"),
        (
            "warning",
            "SCHEMATRON_XPATH_UNSUPPORTED",
            "Test.Named: not evaluated, no local copy of code list http://example.invalid/absent-list.rdf",
            None,
        ),
    ]
    clean = validate_schematron_saxon('<r ok="yes"/>', test_rules)
    assert [issue.code for issue in clean] == ["SCHEMATRON_XPATH_UNSUPPORTED"]


def test_tc_val_saxon_002_input_cannot_read_files_or_the_network(metar_xml: str) -> None:
    """TC-VAL-SAXON-002: an external entity is not resolved, and the file is rejected, not passed."""
    secret = REPO_ROOT / "AGENTS.md"
    attack = f'<?xml version="1.0"?><!DOCTYPE r [<!ENTITY e SYSTEM "{secret.as_uri()}">]><r>&e;</r>'
    issues = validate_schematron_saxon(attack, "2025-2")
    assert [(issue.severity, issue.code) for issue in issues] == [("error", "SCHEMATRON_VALIDATE_ERROR")]
    assert "Agent documentation corpus" not in issues[0].message
    with_doctype = metar_xml.replace("<iwxxm:METAR", "<!DOCTYPE METAR>\n<iwxxm:METAR", 1)
    assert validate_schematron_saxon(with_doctype, "2025-2") == []


def test_tc_val_saxon_002_code_lists_are_local_files() -> None:
    """TC-VAL-SAXON-002: every document() call in the compiled rules is a file under the vendored tree."""
    rule_dir = version_dir("2025-2") / "IWXXM" / "rule"
    rules, removed = schematron_saxon._localise_rules(rule_dir / "iwxxm.sch", "2025-2")
    calls = schematron_saxon._DOCUMENT_CALL.findall(rules)
    assert removed == ()
    assert len(calls) > 20
    assert all(call.startswith(rule_dir.as_uri()) for call in calls)
    # IWXXM 3.0.0 ships no code lists: it reads the 2021-2 copies (D-035).
    assert schematron_saxon._codelist_file("codes.wmo.int-common-nil.rdf", "3.0.0") == (
        version_dir("2021-2") / "IWXXM" / "rule" / "codes.wmo.int-common-nil.rdf"
    )
    assert schematron_saxon._codelist_file("../../../etc/hosts", "2025-2") is None


def test_tc_val_saxon_003_engine_failures_are_errors(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """TC-VAL-SAXON-003: malformed XML and rules that do not compile are errors."""
    bad_xml = validate_schematron_saxon("<r", "2025-2")
    assert [(issue.code, issue.location) for issue in bad_xml] == [("XML_SYNTAX_ERROR", "line 1")]

    sch = tmp_path / "iwxxm.sch"
    sch.write_text(SCH.replace("@ok = 'yes'", "@ok = = ("), encoding="utf-8")
    schematron_saxon.clear_saxon_cache()
    monkeypatch.setattr(schematron_saxon, "schematron_path", lambda _version: sch)
    broken = validate_schematron_saxon("<r/>", "broken-rules")
    schematron_saxon.clear_saxon_cache()
    assert [(issue.severity, issue.code) for issue in broken] == [("error", "SCHEMATRON_COMPILE_ERROR")]


def test_tc_val_saxon_004_engine_choice(metar_xml: str, monkeypatch: pytest.MonkeyPatch) -> None:
    """TC-VAL-SAXON-004: every entry point uses Saxon when it is installed, and says so when it is not."""
    assert schematron_saxon.saxon_available() is True
    assert validate_schematron(metar_xml, "2025-2") == []
    assert validate(metar_xml, iwxxm_version="2025-2").issues == []
    full = validate_iwxxm(metar_xml, iwxxm_version="2025-2", levels=("wellformed", "xsd", "schematron"))
    assert full.issues == []
    broken = validate_iwxxm("<r", iwxxm_version="2025-2", levels=("wellformed", "schematron"))
    assert [issue.code for issue in broken.issues] == ["XML_SYNTAX_ERROR"]

    monkeypatch.setattr(schematron_saxon.importlib.util, "find_spec", lambda _name: None)
    assert schematron_saxon.saxon_available() is False


def test_tc_val_saxon_004_ready_means_installed_and_compiled(monkeypatch: pytest.MonkeyPatch) -> None:
    """TC-VAL-SAXON-004: ready is true for a release that compiles, false with no Saxon or broken rules."""
    assert schematron_saxon.saxon_ready() is True
    assert schematron_saxon.saxon_ready("no-such-release") is False
    monkeypatch.setattr(schematron_saxon, "saxon_available", lambda: False)
    assert schematron_saxon.saxon_ready() is False


THREAD_FIRST = """
import threading
from pathlib import Path
from iwxxm_validate.schematron_saxon import validate_schematron_saxon
xml = Path(r"{metar}").read_text(encoding="utf-8")
seen = []
for _ in range(2):
    worker = threading.Thread(target=lambda: seen.append(validate_schematron_saxon(xml, "2025-2")))
    worker.start()
    worker.join()
seen.append(validate_schematron_saxon(xml, "2025-2"))
print("issues", seen)
"""


def test_tc_val_saxon_004_process_exits_cleanly_when_a_worker_thread_starts_saxon() -> None:
    """TC-VAL-SAXON-004: Saxon started in a worker thread (as the API does) leaves exit code 0."""
    done = subprocess.run(
        [sys.executable, "-c", THREAD_FIRST.format(metar=METAR)],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    assert "issues [[], [], []]" in done.stdout
    assert "Fatal error" not in done.stderr
    assert done.returncode == 0


def test_tc_val_saxon_003_rust_names_the_rules_when_saxon_stops(metar_xml: str) -> None:
    """TC-VAL-SAXON-003: a file with two values where a rule reads one stays rejected, with the failed rule named."""
    from iwxxm_validate import rust_available

    if not rust_available():
        pytest.skip("iwxxm_validate._rust not built (make build-iwxxm-validate-native)")
    one = re.search(r"<iwxxm:prevailingVisibility[^>]*>[^<]*</iwxxm:prevailingVisibility>", metar_xml)
    assert one is not None
    two = metar_xml.replace(one.group(0), one.group(0) * 2, 1)
    two, swapped = re.subn(r'(<iwxxm:airTemperature[^>]*uom=")Cel"', r'\1K"', two, count=1)
    assert swapped == 1
    report = validate_iwxxm(two, iwxxm_version="2025-2", levels=("schematron",))
    codes = [issue.code for issue in report.issues if issue.severity == "error"]
    assert report.ok is False
    assert codes[0] == "SCHEMATRON_VALIDATE_ERROR"
    assert "METAR_SPECI.MeteorologicalAerodromeObservation-3" in codes
