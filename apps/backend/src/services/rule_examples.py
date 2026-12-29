"""Rule catalog pass/fail examples and standard names for GET /lint-issue-catalog.

Examples load from ``config/rules/rule_examples.json``. The file is built by
``scripts/rules/build_rule_examples.py`` from repo TAC fixtures and verified
with the real linter. Codes without an entry have no example.

[Corpus: product §F7] [Corpus: product §F15] [Corpus: domain] [Corpus: api]
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import cast

_REPO_ROOT = Path(__file__).resolve().parents[4]
_EXAMPLES_PATH = _REPO_ROOT / "config" / "rules" / "rule_examples.json"
_EXAMPLE_FIELDS = ("example_pass", "example_pass_why", "example_fail", "example_fail_why")

# Human names for the ``source_id`` values that occur in ISSUE_CATALOG.json and
# iwxxm_validation_catalog.json. Unknown ids (and ``live-eval``, which is not a
# standard) map to None.
SOURCE_NAMES: dict[str, str] = {
    "icao-annex-3": "ICAO Annex 3",
    "icao-eur-doc-014": "ICAO EUR Doc 014",
    "opmet-guidelines-5th": "ICAO OPMET IWXXM Exchange Guidelines (5th edition)",
    "wmo-782": "WMO No. 782",
    "wmo-306-i3-2023": "WMO No. 306 Volume I.3",
    "codes-wmo-int": "WMO Codes Registry",
    "wmo-im-iwxxm": "WMO IWXXM",
    "vona-ahl-fm205": "WMO AHL and FM 205 VONA guidance",
    "fmh-1": "FMH-1 (US Federal Meteorological Handbook No. 1)",
    "eu-2017-373": "Commission Implementing Regulation (EU) 2017/373",
    "faa-aim": "FAA Aeronautical Information Manual",
    "nws-iwxxm-us": "NWS IWXXM-US",
    "manobs-ca": "MANOBS (Canada)",
    "manair-ca": "MANAIR (Canada)",
    "eccc-iwxxm-ca": "ECCC IWXXM-CA",
    "imd-mausam": "IMD Mausam",
}


@dataclass(frozen=True)
class RuleExample:
    """
    Verified pass and fail TAC for one lint code.

    Attributes
    ----------
    example_pass : str
        TAC the linter accepts without this code.
    example_pass_why : str
        One-line reason the pass example is right.
    example_fail : str
        TAC for which the linter reports this code.
    example_fail_why : str
        One-line reason the fail example triggers the code.
    """

    example_pass: str
    example_pass_why: str
    example_fail: str
    example_fail_why: str


def source_name(source_id: str | None) -> str | None:
    """
    Return the human name of a standard from its catalog ``source_id``.

    Parameters
    ----------
    source_id : str or None
        Catalog source id, for example ``icao-annex-3``.

    Returns
    -------
    str or None
        Name such as ``ICAO Annex 3``, or None for unknown or missing ids.
    """
    if not source_id:
        return None
    return SOURCE_NAMES.get(source_id.strip().lower())


@lru_cache(maxsize=1)
def _load_examples() -> dict[str, RuleExample]:
    """
    Read the committed example file into a code-keyed map.

    Returns
    -------
    dict[str, RuleExample]
        Examples by code. Empty when the file is missing.
    """
    if not _EXAMPLES_PATH.is_file():
        return {}
    payload = cast(dict[str, object], json.loads(_EXAMPLES_PATH.read_text(encoding="utf-8")))
    rows = cast(dict[str, dict[str, str]], payload.get("examples") or {})
    return {
        code: RuleExample(
            example_pass=row["pass"],
            example_pass_why=row["pass_why"],
            example_fail=row["fail"],
            example_fail_why=row["fail_why"],
        )
        for code, row in rows.items()
    }


def rule_example(code: str) -> RuleExample | None:
    """
    Return the verified example pair for ``code``.

    Parameters
    ----------
    code : str
        Lint issue code.

    Returns
    -------
    RuleExample or None
        Example pair, or None when no verified example exists.
    """
    return _load_examples().get(code)


def example_fields(code: str) -> dict[str, str | None]:
    """
    Return the four optional example fields for a catalog row.

    Parameters
    ----------
    code : str
        Lint issue code.

    Returns
    -------
    dict[str, str or None]
        ``example_pass``, ``example_pass_why``, ``example_fail``,
        ``example_fail_why``; all None when no example exists.
    """
    found = rule_example(code)
    if found is None:
        empty: dict[str, str | None] = dict.fromkeys(_EXAMPLE_FIELDS)
        return empty
    return {
        "example_pass": found.example_pass,
        "example_pass_why": found.example_pass_why,
        "example_fail": found.example_fail,
        "example_fail_why": found.example_fail_why,
    }
