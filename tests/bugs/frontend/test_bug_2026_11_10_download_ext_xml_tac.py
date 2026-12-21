"""BUG-2026-11-10 — IWXXM downloads are .xml; ZIP pairs TAC .txt/.tac.

UI redesign phase 2 (FR-085) moved downloads to
``apps/frontend/src/utils/workDownloads.ts``: each IWXXM file and each ZIP
member ends in ``.xml``, and ZIP member names are made unique. Behavioral UI
repro: ``apps/frontend/src/app/components/convert/ConvertPage.test.tsx``
(``lists, downloads, removes and zips the files of the session``). This module
locks the wiring contract for CI ``bugs``.
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
FRONTEND = ROOT / "apps" / "frontend" / "src"
OUTPUT_FILENAME = FRONTEND / "utils" / "outputFilename.ts"
OUTPUT_FILENAME_TEST = FRONTEND / "utils" / "outputFilename.test.ts"
WORK_DOWNLOADS = FRONTEND / "utils" / "workDownloads.ts"
UI_REPRO = FRONTEND / "app" / "components" / "convert" / "ConvertPage.test.tsx"
RETIRED_UI_REPRO = FRONTEND / "test" / "bug-2026-11-10-download-ext-xml-tac.test.tsx"


def test_bug_2026_11_10_helpers_exported() -> None:
    """TAC/IWXXM extension helpers and ZIP pair aligner must exist."""
    src = OUTPUT_FILENAME.read_text(encoding="utf-8")
    assert "export function toIwxxmDownloadName" in src
    assert "export function toTacSourceName" in src
    assert "export function alignConversionZipPairs" in src
    assert "export function uniquifyZipMemberNames" in src


def test_bug_2026_11_10_unit_tests_cover_success_and_failure() -> None:
    """Unit suite must assert success mapping and failure/collision modes."""
    src = OUTPUT_FILENAME_TEST.read_text(encoding="utf-8")
    assert "toTacSourceName" in src
    assert "alignConversionZipPairs" in src
    assert "failure" in src.lower() or "collision" in src.lower()
    assert "bulletin_report_1.xml" in src
    assert "never returns .xml" in src or "not.toMatch(/\\.xml$/i)" in src


def test_bug_2026_11_10_downloads_write_xml_members() -> None:
    """Single download and download-all name every IWXXM file ``.xml``."""
    src = WORK_DOWNLOADS.read_text(encoding="utf-8")
    assert "`${sanitizeOutputFilename(report.outputName)}.xml`" in src
    assert "uniquifyZipMemberNames(withXml.map(xmlFileName))" in src
    assert "zip.file(names[index] as string, report.xml as string)" in src
    assert "type: 'application/xml'" in src


def test_bug_2026_11_10_ui_repro_exists() -> None:
    """Vitest UI regression must assert the ``.xml`` download name."""
    assert UI_REPRO.is_file()
    src = UI_REPRO.read_text(encoding="utf-8")
    assert "toHaveBeenLastCalledWith(expect.any(Blob), 'METARTBP.xml')" in src
    assert "download-zip-button" in src
    assert not RETIRED_UI_REPRO.exists()
