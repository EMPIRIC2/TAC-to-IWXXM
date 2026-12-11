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
"""

from __future__ import annotations

import re
from pathlib import Path

from tac2iwxxm.bulletin import _shared as bulletin_shared

_ROOT = Path(__file__).resolve().parents[3]
_AHL = (_ROOT / "apps/frontend/src/utils/ahlHeading.ts").read_text(encoding="utf-8")
_AUTOFILL = (
    _ROOT / "apps/frontend/src/hooks/useFileConverterAhlAutofill.ts"
).read_text(encoding="utf-8")
_PART4 = (_ROOT / "apps/frontend/src/hooks/useFileConverterPart4.ts").read_text(
    encoding="utf-8"
)
_AUTOFILL_TEST = (
    _ROOT / "apps/frontend/src/hooks/useFileConverterAhlAutofill.test.ts"
).read_text(encoding="utf-8")


def _frontend_table() -> dict[str, frozenset[str]]:
    block = _AHL.split("const AHL_TT_BY_PRODUCT", 1)[1].split("};", 1)[0]
    rows = re.findall(r"^\s*([A-Z]+): \[([^\]]*)\],", block, flags=re.MULTILINE)
    return {name: frozenset(re.findall(r"'([A-Z]{2})'", codes)) for name, codes in rows}


def test_bug_2026_12_08_frontend_heading_table_matches_server() -> None:
    assert _frontend_table() == dict(bulletin_shared._PRODUCT_TT)


def test_bug_2026_12_08_inference_and_autofill_respect_the_product() -> None:
    assert "export function ahlFitsProduct" in _AHL
    assert "if (!ahlFitsProduct(bid, ctx.product))" in _AHL
    assert "D.resolveConvertProduct(conversionParams.product, tac)" in _AUTOFILL
    assert "!D.ahlFitsProduct(prev.ahlHeading, product)" in _AUTOFILL
    assert "{ ...prev, ahlHeading: '' }" in _AUTOFILL


def test_bug_2026_12_08_convert_request_omits_a_mismatched_bulletin_id() -> None:
    params = (_ROOT / "apps/frontend/src/utils/convertParams.ts").read_text(
        encoding="utf-8"
    )
    assert "ahlFitsProduct(bar.bulletinId, options.product)" in params
    part3b = (_ROOT / "apps/frontend/src/hooks/useFileConverterPart3b.ts").read_text(
        encoding="utf-8"
    )
    part6 = (_ROOT / "apps/frontend/src/hooks/useFileConverterPart6.ts").read_text(
        encoding="utf-8"
    )
    assert "product: resolvedProduct," in part3b
    assert "product: liveAssistProduct," in part6


def test_bug_2026_12_08_demo_load_resets_the_heading() -> None:
    assert "ahlHeading: ''," in _PART4
    assert "setAhlHeadingManualLock(false);" in _PART4


def test_bug_2026_12_08_regression_tests_exist() -> None:
    assert (
        "drops a METAR heading carried over when the editor switches to a TAF"
        in _AUTOFILL_TEST
    )
    assert (
        "does not build a TAF heading from the default SAAA00 bulletin id"
        in _AUTOFILL_TEST
    )
