"""Station health verdict settings: target, CMO criteria, Schematron flag (FR-090..FR-097).

The values in ``config/station-health/verdict.json`` are owner settings, not
facts: the 95% target and the CMO criteria stay marked "provisional" and
"not set up" until the owner confirms them. A missing or broken file gives the same safe defaults.
[Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Final, cast

logger = logging.getLogger(__name__)

_DEFAULT_PATH: Final[Path] = Path(__file__).resolve().parents[4] / "config" / "station-health" / "verdict.json"

DEFAULT_TARGET_PCT: Final[float] = 95.0
DEFAULT_TARGET_NOTE: Final[str] = "provisional"
DEFAULT_CMO_LABEL: Final[str] = "CMO criteria"
DEFAULT_CMO_NOTE: Final[str] = "not set up"


@dataclass(frozen=True, slots=True)
class VerdictConfig:
    """
    Verdict settings for the Station health overview.

    Attributes
    ----------
    target_pct : float
        Target percent for every metric (owner to confirm).
    target_note : str
        Owner to-do note shown next to the target.
    cmo_members : frozenset[str]
        ICAO codes of CMO member stations (empty until confirmed).
    cmo_label : str
        Label for the CMO criteria.
    cmo_configured : bool
        True only when the owner has set the CMO criteria.
    cmo_note : str
        Note shown while the CMO criteria are not set.
    schematron_in_monitoring : bool
        True when monitoring runs the IWXXM Schematron rules.
    """

    target_pct: float = DEFAULT_TARGET_PCT
    target_note: str = DEFAULT_TARGET_NOTE
    cmo_members: frozenset[str] = frozenset()
    cmo_label: str = DEFAULT_CMO_LABEL
    cmo_configured: bool = False
    cmo_note: str = DEFAULT_CMO_NOTE
    schematron_in_monitoring: bool = False


def _config_path() -> Path:
    """
    Resolve the config path from ``STATION_HEALTH_VERDICT_CONFIG_PATH`` or the default.

    Returns
    -------
    Path
        Path to the verdict JSON file.
    """
    override = os.environ.get("STATION_HEALTH_VERDICT_CONFIG_PATH", "").strip()
    return Path(override) if override else _DEFAULT_PATH


def _read_json(path: Path) -> dict[str, object]:
    """
    Read a JSON object from disk, or an empty dict on any failure.

    Parameters
    ----------
    path : Path
        File to read.

    Returns
    -------
    dict[str, object]
        Parsed object, or ``{}``.
    """
    try:
        loaded: object = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        logger.warning("station health verdict config not readable at %s; using defaults", path)
        return {}
    if not isinstance(loaded, dict):
        return {}
    return cast(dict[str, object], loaded)


def _target(raw: object) -> float:
    """
    Parse the target percent; fall back to 95 when absent or out of range.

    Parameters
    ----------
    raw : object
        Raw JSON value.

    Returns
    -------
    float
        Target percent in ``(0, 100]``.
    """
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        return DEFAULT_TARGET_PCT
    value = float(raw)
    return value if 0.0 < value <= 100.0 else DEFAULT_TARGET_PCT


def _text(raw: object, default: str) -> str:
    """
    Return a stripped non-empty string, or ``default``.

    Parameters
    ----------
    raw : object
        Raw JSON value.
    default : str
        Fallback text.

    Returns
    -------
    str
        Text value.
    """
    if isinstance(raw, str) and raw.strip():
        return raw.strip()[:200]
    return default


def _members(raw: object) -> frozenset[str]:
    """
    Parse the CMO member list (four-character ICAO codes only).

    Parameters
    ----------
    raw : object
        Raw JSON value.

    Returns
    -------
    frozenset[str]
        Upper-case ICAO codes.
    """
    if not isinstance(raw, list):
        return frozenset()
    out: set[str] = set()
    for item in cast(list[object], raw):
        code = str(item).strip().upper() if isinstance(item, str) else ""
        if len(code) == 4 and code.isalnum():
            out.add(code)
    return frozenset(out)


@lru_cache(maxsize=1)
def load_verdict_config() -> VerdictConfig:
    """
    Load and cache the verdict settings.

    Returns
    -------
    VerdictConfig
        Parsed settings, with safe defaults for every missing value.
    """
    data = _read_json(_config_path())
    cmo_raw = data.get("cmo_criteria")
    cmo: dict[str, object] = cast(dict[str, object], cmo_raw) if isinstance(cmo_raw, dict) else {}
    return VerdictConfig(
        target_pct=_target(data.get("target_pct")),
        target_note=_text(data.get("target_note"), DEFAULT_TARGET_NOTE),
        cmo_members=_members(data.get("cmo_members")),
        cmo_label=_text(cmo.get("label"), DEFAULT_CMO_LABEL),
        cmo_configured=cmo.get("configured") is True,
        cmo_note=_text(cmo.get("note"), DEFAULT_CMO_NOTE),
        schematron_in_monitoring=data.get("schematron_in_monitoring") is True,
    )


def clear_verdict_config_cache() -> None:
    """Clear the cached verdict settings (tests)."""
    load_verdict_config.cache_clear()


__all__ = ["VerdictConfig", "clear_verdict_config_cache", "load_verdict_config"]
