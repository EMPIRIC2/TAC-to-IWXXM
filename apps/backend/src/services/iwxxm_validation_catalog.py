"""IWXXM validation catalog rows for GET /lint-issue-catalog (EV-061 / #1014).

Loads operator-facing rows from ``config/rules/iwxxm_validation_catalog.json``
(also merged into ``ISSUE_CATALOG`` by ``make catalog-regen``).

[Corpus: product §F2] [Corpus: product §F7] [Corpus: product §F15] [Corpus: domain]
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, cast

_REPO_ROOT = Path(__file__).resolve().parents[4]
_CATALOG_PATH = _REPO_ROOT / "config" / "rules" / "iwxxm_validation_catalog.json"


@lru_cache(maxsize=1)
def _load_catalog_payload() -> dict[str, Any]:
    """
    Read the committed IWXXM validation catalog JSON.

    Returns
    -------
    dict[str, Any]
        Parsed catalog object with a non-empty ``issues`` list.

    Raises
    ------
    FileNotFoundError
        When the committed JSON path is missing.
    ValueError
        When the JSON is not an object or has no issues.
    """
    if not _CATALOG_PATH.is_file():
        raise FileNotFoundError(
            f"Missing IWXXM validation catalog at {_CATALOG_PATH}. Restore config/rules/iwxxm_validation_catalog.json."
        )
    raw_payload: object = json.loads(_CATALOG_PATH.read_text(encoding="utf-8"))
    if not isinstance(raw_payload, dict):
        raise ValueError("iwxxm_validation_catalog.json must be an object")
    payload = cast(dict[str, Any], raw_payload)
    issues_obj: object = payload.get("issues")
    if not isinstance(issues_obj, list) or not issues_obj:
        raise ValueError("iwxxm_validation_catalog.json must list issues")
    return payload


def iwxxm_validation_catalog_rows() -> list[dict[str, Any]]:
    """
    Return IWXXM validation catalog entries (``family=iwxxm``).

    Returns
    -------
    list[dict[str, Any]]
        Rows ready to merge into the lint-issue-catalog response.
    """
    payload = _load_catalog_payload()
    issues_obj = cast(list[object], payload["issues"])
    rows: list[dict[str, Any]] = []
    for raw in issues_obj:
        if not isinstance(raw, dict):
            continue
        row = cast(dict[str, Any], raw)
        if not row.get("code"):
            continue
        rows.append(dict(row))
    return rows


__all__ = ["iwxxm_validation_catalog_rows"]
