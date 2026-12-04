"""Caribbean / Belize tester lock: incomplete TAF issue time ``15055Z``.

MANUAL_INPUT_5 / TAFMZBZ1_20260930120906 — detect-only, no silent autocorrect.

[Corpus: product §F6/F20] [Corpus: tests]
"""

from __future__ import annotations

from tac2iwxxm.convert import convert
from tac_validate.api import lint

_TAC = "TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_GOOD = "TAF MZBZ 151055Z 1512/1618 09010KT 9999 FEW020 SCT040="


def test_belize_manual_input_5_incomplete_issue_time_lint_and_convert() -> None:
    """Fail-closed lint + convert messaging for truncated ``15055Z``."""
    report = lint(_TAC, product="TAF")
    assert any(i.code == "INCOMPLETE_ISSUE_TIME" for i in report.issues)

    hard = convert(_TAC, product="TAF", bulletin_date="2026-09-30")
    assert any(i.code == "TRANSLATION_FAILED" for i in hard.issues)
    assert any("15055Z" in i.message for i in hard.issues)
    assert all("151055Z" not in i.message for i in hard.issues)

    preview = convert(_TAC, product="TAF", preview=True, bulletin_date="2026-09-30")
    assert preview.ok is False
    assert any(i.code == "INCOMPLETE_ISSUE_TIME" for i in preview.issues)

    good = convert(_GOOD, product="TAF", bulletin_date="2026-09-30")
    assert good.ok is True
    assert "translationFailedTAC" not in good.xml
