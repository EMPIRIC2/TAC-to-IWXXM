"""Map a conversion profile to TAC quality and IWXXM output policy ids (#1216 M5).

Validators stay dumb loaders. This module only resolves document ids.
An optional ``TAC2IWXXM_PROFILE_DIR`` overlay layers policy ids onto the builtin
``annex3`` binding for the conversion profile ids in its header.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import cast

import yaml

from tac2iwxxm.profile_registry import EMIT_ANNEX3, resolve_semantic_profile

ENV_PROFILE_DIR = "TAC2IWXXM_PROFILE_DIR"


class ProfileResolveError(ValueError):
    """
    Conversion profile id is unknown, or an overlay cannot be read.

    Attributes
    ----------
    args : tuple
        Arguments passed to the exception constructor.
    """


@dataclass(frozen=True, slots=True)
class ResolvedValidationPolicies:
    """
    Policy document ids bound to one conversion profile.

    Attributes
    ----------
    canonical : str
        Canonical.
    emit_key : str
        Emit key.
    tac_quality_policy_id : str
        TAC quality policy ID.
    iwxxm_output_policy_id : str
        IWXXM output policy ID.
    """

    canonical: str
    emit_key: str
    tac_quality_policy_id: str
    iwxxm_output_policy_id: str


@dataclass(frozen=True, slots=True)
class _ProfileOverlay:
    """Internal helper ``_ProfileOverlay``."""

    profiles: tuple[str, ...]
    tac_quality_policy_id: str | None
    iwxxm_output_policy_id: str | None


def _string_list(value: object, *, label: str) -> tuple[str, ...]:
    """
    Internal helper ``_string_list``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    label : str
        Argument ``label``.

    Returns
    -------
    tuple[str, ...]
        Return value.
    """
    if not isinstance(value, list) or not value:
        msg = label
        raise ProfileResolveError(msg)
    out: list[str] = []
    for item in cast(list[object], value):
        if not isinstance(item, str) or not item.strip():
            msg = label
            raise ProfileResolveError(msg)
        out.append(item.strip())
    return tuple(out)


def _optional_id(value: object, *, field: str) -> str | None:
    """
    Internal helper ``_optional_id``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    field : str
        Argument ``field``.

    Returns
    -------
    str | None
        Return value.
    """
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        msg = f"{field} must be a string when set"
        raise ProfileResolveError(msg)
    return value.strip()


def _load_profile_overlays() -> tuple[_ProfileOverlay, ...]:
    """
    Internal helper ``_load_profile_overlays``.

    Returns
    -------
    tuple[_ProfileOverlay, ...]
        Return value.
    """
    raw_dir = os.environ.get(ENV_PROFILE_DIR, "").strip()
    if not raw_dir:
        return ()
    directory = Path(raw_dir)
    if not directory.is_dir():
        msg = f"Profile directory is not a folder: {directory}"
        raise ProfileResolveError(msg)
    found: list[_ProfileOverlay] = []
    for path in sorted(directory.iterdir()):
        if path.suffix.lower() not in {".yaml", ".yml"}:
            continue
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            msg = f"{path.name} must be a mapping"
            raise ProfileResolveError(msg)
        mapping = cast(dict[str, object], data)
        extends_raw = mapping.get("extends")
        if isinstance(extends_raw, str):
            extends_values: object = [extends_raw]
        else:
            extends_values = extends_raw
        extends = _string_list(extends_values, label=f"{path.name} must extend one builtin")
        if len(extends) != 1 or extends[0] != EMIT_ANNEX3:
            if len(extends) != 1:
                msg = f"{path.name} must extend one builtin"
            else:
                msg = f"{path.name} extends unknown builtin {extends[0]}"
            raise ProfileResolveError(msg)
        profiles = _string_list(mapping.get("profiles"), label=f"{path.name} needs a profiles list")
        found.append(
            _ProfileOverlay(
                profiles=profiles,
                tac_quality_policy_id=_optional_id(
                    mapping.get("tac_quality_policy_id"),
                    field="tac_quality_policy_id",
                ),
                iwxxm_output_policy_id=_optional_id(
                    mapping.get("iwxxm_output_policy_id"),
                    field="iwxxm_output_policy_id",
                ),
            )
        )
    return tuple(found)


def resolve_validation_policies(
    profile: str,
    *,
    product: str | None = None,
    tac_policy: str | None = None,
    iwxxm_policy: str | None = None,
) -> ResolvedValidationPolicies:
    """
    Resolve ``profile`` to TAC quality and IWXXM output policy ids.

    Parameters
    ----------
    profile : str
        Canonical conversion profile id or legacy alias (``ICAO_2025``, ``annex3``).

    product : str | None, optional
        Optional F6 product id. ``TAF``, ``SIGMET``, ``AIRMET``, ``VAA`` and ``TCA``
        have their own TAC quality document (M4 / #1230).

    tac_policy : str | None, optional
        Optional override for the TAC quality policy id (CLI ``--policy``).

    iwxxm_policy : str | None, optional
        Optional override for the IWXXM output policy id (CLI ``--policy``).

    Returns
    -------
    ResolvedValidationPolicies
        ``profile`` to TAC quality and IWXXM output policy ids.
    """
    resolved = resolve_semantic_profile(profile, allow_emit_key=True)
    if resolved is None:
        msg = f"unknown conversion profile {profile!r}"
        raise ProfileResolveError(msg)
    product_l = (product or "").strip().lower()
    quality = product_l if product_l in {"taf", "sigmet", "airmet", "vaa", "tca"} else "metar"
    tac_id = f"annex3-{quality}-quality"
    iwxxm_id = "annex3-iwxxm-output"
    keys = {resolved.emit_key, resolved.canonical, profile.strip()}
    for overlay in _load_profile_overlays():
        if keys.isdisjoint(overlay.profiles):
            continue
        if overlay.tac_quality_policy_id:
            tac_id = overlay.tac_quality_policy_id
        if overlay.iwxxm_output_policy_id:
            iwxxm_id = overlay.iwxxm_output_policy_id
    tac_override = tac_policy.strip() if isinstance(tac_policy, str) and tac_policy.strip() else ""
    iwxxm_override = iwxxm_policy.strip() if isinstance(iwxxm_policy, str) and iwxxm_policy.strip() else ""
    return ResolvedValidationPolicies(
        canonical=resolved.canonical,
        emit_key=resolved.emit_key,
        tac_quality_policy_id=tac_override or tac_id,
        iwxxm_output_policy_id=iwxxm_override or iwxxm_id,
    )


__all__ = [
    "ENV_PROFILE_DIR",
    "ProfileResolveError",
    "ResolvedValidationPolicies",
    "resolve_validation_policies",
]
