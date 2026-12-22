"""BUG-2026-12-08 - "abbreviated heading is not valid" after a source switch.

An operator converted a file whose bulletin heading was ``SA...`` (METAR), then
loaded a TAF example. The editor kept the old heading (or built one from the
kept bulletin id, including the ``SAAA00`` default) and sent it with the TAF.
The convert API rejects a heading whose data type does not fit the product, so
the Decoder tab showed the heading error for a valid report.

The server also builds a heading from ``bulletin_id`` + ``issuing_center``, so a
bulletin id kept from the METAR file failed the TAF the same way.

The editor must only send a heading whose data type fits the product, drop a
carried-over heading that does not, and reset the heading when a demo loads.
The frontend product table must stay equal to the server table.

Amended 2026-12-18: AHL autofill and the demo-load heading reset were retired
with the old Convert workbench in UI redesign phase 2 (FR-085). The heading
helpers and the request filter stay guarded.
"""

from __future__ import annotations

import re
from pathlib import Path

from tac2iwxxm.bulletin import _shared as bulletin_shared

_ROOT = Path(__file__).resolve().parents[3]
_AHL = (_ROOT / "apps/frontend/src/utils/ahlHeading.ts").read_text(encoding="utf-8")
_FE = _ROOT / "apps/frontend/src"
# AHL autofill and the old Convert workbench hooks were retired in UI redesign
# phase 2 (FR-085).
_RETIRED = (
    _FE / "hooks/useFileConverterAhlAutofill.ts",
    _FE / "hooks/useFileConverterAhlAutofill.test.ts",
    _FE / "hooks/useFileConverterPart3b.ts",
    _FE / "hooks/useFileConverterPart4.ts",
    _FE / "hooks/useFileConverterPart6.ts",
)


def _frontend_table() -> dict[str, frozenset[str]]:
    block = _AHL.split("const AHL_TT_BY_PRODUCT", 1)[1].split("};", 1)[0]
    rows = re.findall(r"^\s*([A-Z]+): \[([^\]]*)\],", block, flags=re.MULTILINE)
    return {name: frozenset(re.findall(r"'([A-Z]{2})'", codes)) for name, codes in rows}


def test_bug_2026_12_08_frontend_heading_table_matches_server() -> None:
    assert _frontend_table() == dict(bulletin_shared._PRODUCT_TT)


def test_bug_2026_12_08_inference_respects_the_product() -> None:
    assert "export function ahlFitsProduct" in _AHL
    assert "if (!ahlFitsProduct(bid, ctx.product))" in _AHL


def test_bug_2026_12_08_convert_request_omits_a_mismatched_bulletin_id() -> None:
    params = (_FE / "utils/convertParams.ts").read_text(encoding="utf-8")
    assert "ahlFitsProduct(bar.bulletinId, options.product)" in params


def test_bug_2026_12_08_regression_tests_exist() -> None:
    ahl_test = (_FE / "utils/ahlHeading.test.ts").read_text(encoding="utf-8")
    assert "R: ahlFitsProduct mirrors the server product table" in ahl_test
    assert "R: context ids do not head a TAC of another product" in ahl_test


def test_bug_2026_12_08_autofill_retired() -> None:
    """Retired with the old Convert workbench in UI redesign phase 2 (FR-085)."""
    assert not [path for path in _RETIRED if path.exists()]
