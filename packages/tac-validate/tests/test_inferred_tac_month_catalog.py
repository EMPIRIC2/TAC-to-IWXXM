"""Catalog + provenance for INFERRED_TAC_MONTH.

[Corpus: tests] [Corpus: domain]
"""

from __future__ import annotations

from tac_validate.catalog_attribution import attribution_for
from tac_validate.issue_registry import by_code


def test_inferred_tac_month_catalog_row_documents_rule() -> None:
    spec = by_code("INFERRED_TAC_MONTH")
    assert spec is not None
    assert spec.severity == "info"
    assert "previous month" in spec.message_template
    assert "2026-12-01" in spec.message_template
    assert "2026-11-08" in spec.message_template
    assert "2025-12-31" in spec.message_template
    assert "time" in spec.tags


def test_inferred_tac_month_has_source_attribution() -> None:
    row = attribution_for("INFERRED_TAC_MONTH")
    assert row.get("source_id") == "icao-annex-3"
    assert row.get("source_attribution")
    assert "previous month" in (row.get("source_attribution") or "")
