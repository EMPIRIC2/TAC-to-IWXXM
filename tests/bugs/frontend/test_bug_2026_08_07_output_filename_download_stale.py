"""BUG-2026-08-07 / #904 - Download must use current Output filename after convert.

UI redesign phase 2 (FR-085) moved downloads to
``apps/frontend/src/utils/workDownloads.ts``. The file name comes from the
report's current ``outputName`` each time the operator downloads. Behavioral UI
repro: ``apps/frontend/src/app/components/convert/ConvertPage.test.tsx``
(``lists, downloads, removes and zips the files of the session``). This module
locks the wiring contract for CI ``bugs``.
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
FRONTEND = ROOT / "apps" / "frontend" / "src"
OUTPUT_FILENAME = FRONTEND / "utils" / "outputFilename.ts"
WORK_DOWNLOADS = FRONTEND / "utils" / "workDownloads.ts"
RETIRED_DOWNLOAD_NAME = FRONTEND / "hooks" / "fileConverterDownloadName.ts"


def test_bug_2026_08_07_manual_download_helper_exported() -> None:
    """Helper derives download XML name from the *current* field (not baked name)."""
    src = OUTPUT_FILENAME.read_text(encoding="utf-8")
    assert "export function manualDownloadXmlName" in src


def test_bug_2026_08_07_download_uses_current_output_name() -> None:
    """Single + ZIP download paths name files from the report's current outputName."""
    src = WORK_DOWNLOADS.read_text(encoding="utf-8")
    assert "sanitizeOutputFilename(report.outputName)" in src
    assert "xmlFileName(report)" in src
    assert "withXml.map(xmlFileName)" in src
    # Stale pattern: download attribute from convert-time originalName alone.
    assert "originalName" not in src
    assert not RETIRED_DOWNLOAD_NAME.exists()
