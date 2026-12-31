"""TC-F6-010 / 011 / 012 edge cases (T5.6 / UJ-008-010).

Spec: docs/test-plan.md TC-F6-010-012; docs/user-journeys.md UJ-008-010.
"""

from __future__ import annotations


def test_tc_f6_010_unknown_product_structured_error() -> None:
    """UJ-008: unknown product → structured UNSUPPORTED_PRODUCT; no silent success."""
    from tac2iwxxm import convert

    result = convert("METAR KJFK 231751Z NIL=", product="NOTAPRODUCT")
    assert result.ok is False
    assert result.xml is None
    assert any(i.code == "UNSUPPORTED_PRODUCT" for i in result.issues)
    assert "gifts" not in (result.issues[0].message or "").lower()
