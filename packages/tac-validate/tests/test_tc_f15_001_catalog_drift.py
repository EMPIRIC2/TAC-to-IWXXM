"""TC-F15-001 / E11-22 - ISSUE_CATALOG drift vs ``issue_registry.ISSUES``.

Committed ``config/rules/ISSUE_CATALOG.{md,json}`` must match a fresh
export from the registry plus ``iwxxm_validation_catalog.json``
(``make catalog-regen``).
"""

from __future__ import annotations

import json
from pathlib import Path

import tac_validate.catalog_attribution as catalog_attribution
from tac_validate.catalog_attribution import attribution_for
from tac_validate.issue_registry import ISSUES

REPO = Path(__file__).resolve().parents[3]
CATALOG_JSON = REPO / "config" / "rules" / "ISSUE_CATALOG.json"
CATALOG_MD = REPO / "config" / "rules" / "ISSUE_CATALOG.md"
IWXXM_VALIDATION_CATALOG = REPO / "config" / "rules" / "iwxxm_validation_catalog.json"


def _iwxxm_rows() -> list[dict[str, object]]:
    """ISSUE_CATALOG-shaped rows from the IWXXM validation catalog."""
    if not IWXXM_VALIDATION_CATALOG.is_file():
        return []
    payload = json.loads(IWXXM_VALIDATION_CATALOG.read_text(encoding="utf-8"))
    rows: list[dict[str, object]] = []
    for raw in payload.get("issues") or []:
        if not isinstance(raw, dict) or not raw.get("code"):
            continue
        code = str(raw["code"])
        attr = attribution_for(code)
        # Prefer packaged attribution when present; else catalog JSON cites.
        if not attr.get("source_attribution"):
            attr = {
                "source_id": raw.get("source_id"),
                "source_url": raw.get("source_url"),
                "source_attribution": raw.get("source_attribution"),
            }
        rows.append(
            {
                "code": code,
                "severity": raw.get("severity"),
                "message_template": raw.get("message_template"),
                "product": raw.get("product"),
                "tags": list(raw.get("tags") or []),
                "source_id": attr.get("source_id"),
                "source_url": attr.get("source_url"),
                "source_attribution": attr.get("source_attribution"),
            }
        )
    return rows


def _registry_rows() -> list[dict[str, object]]:
    """Registry + EV-040 provenance attribution (same shape as ``make catalog-regen``)."""
    rows: list[dict[str, object]] = []
    seen: set[str] = set()
    for spec in ISSUES:
        attr = attribution_for(spec.code)
        seen.add(spec.code)
        rows.append(
            {
                "code": spec.code,
                "severity": spec.severity,
                "message_template": spec.message_template,
                "product": spec.product,
                "tags": list(spec.tags),
                "source_id": attr["source_id"],
                "source_url": attr["source_url"],
                "source_attribution": attr["source_attribution"],
            }
        )
    for row in _iwxxm_rows():
        code = str(row.get("code") or "")
        if not code or code in seen:
            continue
        seen.add(code)
        rows.append(row)
    rows.sort(key=lambda r: str(r["code"]))
    return rows


def test_issue_catalog_json_matches_registry() -> None:
    catalog_attribution._load.cache_clear()
    assert CATALOG_JSON.is_file(), "missing ISSUE_CATALOG.json - run make catalog-regen"
    payload = json.loads(CATALOG_JSON.read_text(encoding="utf-8"))
    assert payload["schema_version"] == 1
    assert "generated from tac_validate.issue_registry" in payload["source"]
    assert "PROVENANCE_MAP" in payload["source"]
    assert "iwxxm_validation_catalog.json" in payload["source"]
    assert payload["issues"] == _registry_rows()


def test_issue_catalog_md_lists_every_code() -> None:
    assert CATALOG_MD.is_file(), "missing ISSUE_CATALOG.md - run make catalog-regen"
    text = CATALOG_MD.read_text(encoding="utf-8")
    assert "generated from tac_validate.issue_registry" in text
    assert "iwxxm_validation_catalog.json" in text
    assert "Source attribution" in text
    assert "Registry module pending" not in text
    for spec in ISSUES:
        assert f"`{spec.code}`" in text, f"catalog MD missing {spec.code}"
        assert f"`{spec.severity}`" in text
    assert "`OUTPUT_VALIDATION_WARNING`" in text
