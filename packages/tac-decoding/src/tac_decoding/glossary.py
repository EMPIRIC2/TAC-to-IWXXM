"""Extensible decode glossary - official tables + YAML overrides (F9).

Merge order: official/near-official meanings first, then YAML overlay
(``decode_glossary.yaml`` / ``TAC_DECODING_GLOSSARY_PATH`` or legacy
``TAC2IWXXM_DECODE_GLOSSARY_PATH`` wins on conflict).
Optional location-name resolver (F3) soft-fails to ICAO designator.
"""

from __future__ import annotations

import os
from collections.abc import Callable, Mapping
from functools import lru_cache
from importlib import resources
from pathlib import Path
from typing import Any, cast

import yaml


def _tokens_from_mapping(raw: object) -> dict[str, str]:
    """
    Internal helper ``_tokens_from_mapping``.

    Parameters
    ----------
    raw : object
        Argument ``raw``.

    Returns
    -------
    dict[str, str]
        Return value.
    """
    if not isinstance(raw, dict):
        return {}
    mapping = cast(Mapping[Any, Any], raw)
    tokens_raw = mapping.get("tokens", mapping)
    if not isinstance(tokens_raw, dict):
        return {}
    token_map = cast(Mapping[Any, Any], tokens_raw)
    out: dict[str, str] = {}
    for key, value in token_map.items():
        if isinstance(key, str) and isinstance(value, str) and key.strip() and value.strip():
            out[key.strip().upper()] = value.strip()
    return out


# Official / near-official abbreviations (WMO codes / Annex 3 / EUR App A cites -
# short meanings only; no copyrighted prose). Keys are uppercase TAC tokens.
_OFFICIAL_TOKENS: dict[str, str] = {
    # Spatial / intensity (SIGMET / AIRMET)
    "OBSC": "obscured",
    "EMBD": "embedded",
    "FRQ": "frequent",
    "SQL": "squall line",
    "ISOL": "isolated",
    "OCNL": "occasional",
    "SEV": "severe",
    "MOD": "moderate",
    "HVY": "heavy",
    "VALID": "validity period marker",
    "OF": "of",
    "AND": "and",
    "FIR/UIR": "flight information region / upper information region",
    # Hazards
    "TS": "thunderstorm",
    "TSGR": "thunderstorm with hail",
    # Present / forecast weather (WMO 4678) — Code names dictionary (F9)
    "VCSH": "showers in the vicinity",
    "VCTS": "thunderstorm in the vicinity",
    "SH": "showers",
    "SHRA": "showers of rain",
    "RETS": "recent thunderstorm",
    "RESH": "recent showers",
    "ICE": "icing",
    "TURB": "turbulence",
    "MTW": "mountain wave",
    "DS": "duststorm",
    "SS": "sandstorm",
    "VA": "volcanic ash",
    "TC": "tropical cyclone",
    "GR": "hail",
    "FZRA": "freezing rain",
    "LINE": "line",
    "RDOACT": "radioactive",
    "CLD": "cloud",
    "CB": "cumulonimbus",
    "TCU": "towering cumulus",
    # Movement / intensity change
    "STNR": "stationary",
    "WKN": "weakening",
    "DECR": "decreasing / weakening",
    "INTSF": "intensifying",
    "NC": "no change",
    "MOV": "moving",
    # Observation / forecast markers
    "OBS": "observed",
    "FCST": "forecast",
    "TOP": "top",
    "ABV": "above",
    "BLW": "below",
    "FL": "flight level",
    "FIR": "flight information region",
    "UIR": "upper flight information region",
    "CNL": "cancel",
    # Advisory keywords
    "ADVISORY": "advisory",
    "VAA": "volcanic ash advisory",
    "TCA": "tropical cyclone advisory",
    "DTG": "date-time group",
    "VOLCANO": "volcano",
    "PSN": "position",
    "AREA": "area",
    "SUMMIT": "summit",
    "VAAC": "volcanic ash advisory centre",
    "TCAC": "tropical cyclone advisory centre",
    # WMO abbreviated-heading TT + operator issue codes (code-names / live tips)
    "SA": "METAR abbreviated heading (TT=SA)",
    "SP": "SPECI abbreviated heading (TT=SP)",
    "METAR": "routine aerodrome report",
    "SPECI": "special aerodrome report",
    "UNKNOWN_ICAO": "ICAO location indicator not found in the airport catalog",
    "INVALID_AHL": "malformed WMO abbreviated heading (TTAAii CCCC YYGGgg)",
    "TRANSLATION_FAILED": "convert emitted quarantine IWXXM; not an operational product",
}

_ENV_PATH = "TAC_DECODING_GLOSSARY_PATH"
_LEGACY_ENV_PATH = "TAC2IWXXM_DECODE_GLOSSARY_PATH"
ENV_LOCATION_NAMES_PATH = "TAC_DECODING_LOCATION_NAMES_PATH"

LocationNameResolver = Callable[[str], str | None]

_location_name_resolver: LocationNameResolver | None = None


def set_location_name_resolver(resolver: LocationNameResolver | None) -> None:
    """
    Install an optional ICAO→name lookup for decode. It must answer from memory.

    Parameters
    ----------
    resolver : LocationNameResolver | None
        Callable returning a place name for an ICAO designator, or ``None`` on
        miss. ``None`` clears the resolver (designator-only explanations).
    """
    global _location_name_resolver
    _location_name_resolver = resolver


def _load_location_name_table() -> dict[str, str]:
    """
    Load the optional ICAO→name YAML table.

    The file is a mapping of designator to place name. There is no packaged
    default. A missing path, unreadable file, or non-mapping document yields
    an empty table. Never raises.

    Returns
    -------
    dict[str, str]
        Uppercase designators to stripped place names.
    """
    raw_path = os.environ.get(ENV_LOCATION_NAMES_PATH, "").strip()
    if not raw_path:
        return {}
    path = Path(raw_path)
    try:
        text = path.read_text(encoding="utf-8")
        loaded = yaml.safe_load(text)
    except (OSError, yaml.YAMLError):
        return {}
    if not isinstance(loaded, dict):
        return {}
    mapping = cast(Mapping[Any, Any], loaded)
    names = mapping.get("names", mapping)
    if not isinstance(names, dict):
        return {}
    out: dict[str, str] = {}
    for key, value in cast(Mapping[Any, Any], names).items():
        if not isinstance(key, str) or not isinstance(value, str):
            continue
        designator = key.strip().upper()
        place = value.strip()
        if designator and place:
            out[designator] = place
    return out


def resolve_location_name(icao: str) -> str | None:
    """
    Resolve an ICAO designator via the installed hook, else the YAML name table.

    An installed ``set_location_name_resolver`` wins and does not fall through
    to the table. With no hook, ``TAC_DECODING_LOCATION_NAMES_PATH`` supplies
    names. A miss returns ``None`` (designator-only copy). Never raises.

    Parameters
    ----------
    icao : str
        ICAO location indicator.

    Returns
    -------
    str | None
        Place name when resolvable; ``None`` on miss or when no source is set.
    """
    designator = icao.strip().upper()
    if _location_name_resolver is not None:
        try:
            return _location_name_resolver(designator)
        except Exception:
            return None
    return _load_location_name_table().get(designator)


def _packaged_overlay_tokens() -> dict[str, str]:
    """
    Internal helper ``_packaged_overlay_tokens``.

    Returns
    -------
    dict[str, str]
        Return value.
    """
    try:
        root = resources.files("tac_decoding")
        data = root.joinpath("data", "decode_glossary.yaml")
        if not data.is_file():
            # Editable installs may expose a real path.
            fallback = Path(__file__).resolve().parent / "data" / "decode_glossary.yaml"
            return _load_yaml_tokens(fallback)
        return _tokens_from_mapping(yaml.safe_load(data.read_text(encoding="utf-8")))
    except (FileNotFoundError, ModuleNotFoundError, TypeError, AttributeError, OSError):
        fallback = Path(__file__).resolve().parent / "data" / "decode_glossary.yaml"
        return _load_yaml_tokens(fallback)


def _load_yaml_tokens(path: Path) -> dict[str, str]:
    """
    Internal helper ``_load_yaml_tokens``.

    Parameters
    ----------
    path : Path
        Argument ``path``.

    Returns
    -------
    dict[str, str]
        Return value.
    """
    if not path.is_file():
        return {}
    return _tokens_from_mapping(yaml.safe_load(path.read_text(encoding="utf-8")))


def _merge_tables(official: dict[str, str], overlay: dict[str, str]) -> dict[str, str]:
    """
    Internal helper ``_merge_tables``.

    Parameters
    ----------
    official : dict[str, str]
        Argument ``official``.

    overlay : dict[str, str]
        Argument ``overlay``.

    Returns
    -------
    dict[str, str]
        Return value.
    """
    merged = dict(official)
    merged.update(overlay)
    return merged


@lru_cache(maxsize=1)
def load_glossary() -> dict[str, str]:
    """
    Load official token meanings merged with packaged + env YAML overlays.

    Returns
    -------
    dict[str, str]
        Uppercase token → English meaning. Env path overrides packaged YAML keys.
    """
    overlay: dict[str, str] = {}
    overlay.update(_packaged_overlay_tokens())
    env_path = os.environ.get(_ENV_PATH, "").strip() or os.environ.get(_LEGACY_ENV_PATH, "").strip()
    if env_path:
        overlay.update(_load_yaml_tokens(Path(env_path)))
    return _merge_tables(_OFFICIAL_TOKENS, overlay)


def reload_glossary() -> dict[str, str]:
    """
    Clear the glossary cache and reload (tests / hot reload).

    Returns
    -------
    dict[str, str]
        Clear the glossary cache and reload (tests / hot reload).
    """
    load_glossary.cache_clear()
    return load_glossary()


def meaning_for(token: str) -> str:
    """
    Return the glossary meaning for ``token``.

    Parameters
    ----------
    token : str
        TAC token (case-insensitive).

    Returns
    -------
    str
        English meaning, or empty string if unknown.
    """
    return load_glossary().get(token.upper(), "")


def explain_glossary_token(token: str, *, fallback: str | None = None) -> str | None:
    """
    Build an explanation from the glossary, falling back to ``fallback``.

    Parameters
    ----------
    token : str
        TAC token.

    fallback : str | None, optional
        Category-style label when the token is not in the glossary.

    Returns
    -------
    str | None
        Capitalized meaning or fallback; ``None`` if both missing.
    """
    meaning = meaning_for(token)
    if meaning:
        return meaning[0].upper() + meaning[1:] if meaning else meaning
    return fallback


__all__ = [
    "explain_glossary_token",
    "load_glossary",
    "meaning_for",
    "reload_glossary",
    "resolve_location_name",
    "set_location_name_resolver",
]
