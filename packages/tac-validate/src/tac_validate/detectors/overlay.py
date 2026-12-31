"""Lay the rules of an operator pack over a pack of the package."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any, cast

from tac_validate.detectors.models import DetectorError, DetectorPack, DetectorRule


def _header_extends(value: object, *, name: str) -> str | None:
    """Parse a single builtin id from ``extends`` (or raise).

    Parameters
    ----------
    value : object
        Raw ``extends`` field from detector YAML.
    name : str
        Pack id used in error messages.

    Returns
    -------
    str | None
        Builtin pack id, or ``None`` when extends is empty.
    """
    if value is None or value == []:
        return None
    if isinstance(value, str) and value.strip():
        return value.strip()
    if isinstance(value, list):
        items = cast(list[object], value)
        if len(items) == 1 and isinstance(items[0], str) and items[0].strip():
            return items[0].strip()
    msg = f"{name} must extend one builtin"
    raise DetectorError(msg)


def _header_profiles(value: object, *, name: str) -> tuple[str, ...]:
    """Read the profile ids an overlay is for."""
    if value is None:
        return ()
    if not isinstance(value, list) or not value:
        msg = f"{name} needs a profiles list"
        raise DetectorError(msg)
    out: list[str] = []
    for item in cast(list[object], value):
        if not isinstance(item, str) or not item:
            msg = f"{name} needs a profiles list"
            raise DetectorError(msg)
        out.append(item)
    return tuple(out)


def _merge_detector_rules(
    base: tuple[DetectorRule, ...],
    extra: tuple[DetectorRule, ...],
) -> tuple[DetectorRule, ...]:
    """Replace the rules that have the same id and add the others at the end."""
    replacement = {rule.id: rule for rule in extra}
    seen = {rule.id for rule in base}
    merged = [replacement.get(rule.id, rule) for rule in base]
    merged.extend(rule for rule in extra if rule.id not in seen)
    return tuple(merged)


def take_detector_overlay(
    raw: object,
    pack: DetectorPack,
    catalog: Mapping[str, DetectorPack],
    *,
    profile: str | None,
) -> DetectorPack | None:
    """Return the pack to use for this overlay, or None when the profile is not in its list.

    Examples
    --------
    >>> from tac_validate.detectors.models import DetectorPack
    >>> pack = DetectorPack(id='mine', stage='token', products=frozenset({'TAF'}), rules=())
    >>> take_detector_overlay({}, pack, {}, profile=None).id
    'mine'
    """
    mapping = cast(Mapping[str, Any], raw)
    base_id = _header_extends(mapping.get("extends"), name=pack.id)
    profiles = _header_profiles(mapping.get("profiles"), name=pack.id)
    if base_id is None and pack.id not in catalog:
        if profiles:
            msg = f"{pack.id} profiles require extends"
            raise DetectorError(msg)
        return pack
    if base_id is None:
        msg = f"{pack.id} must extend one builtin"
        raise DetectorError(msg)
    if not profiles:
        msg = f"{pack.id} needs a profiles list"
        raise DetectorError(msg)
    parent = catalog.get(base_id)
    if parent is None:
        msg = f"{pack.id} extends unknown builtin {base_id}"
        raise DetectorError(msg)
    if pack.stage != parent.stage:
        msg = f"{pack.id} stage must match {base_id}"
        raise DetectorError(msg)
    if profile is None or profile not in profiles:
        return None
    return DetectorPack(
        id=parent.id,
        stage=parent.stage,
        products=parent.products,
        rules=_merge_detector_rules(parent.rules, pack.rules),
        source_path=parent.source_path,
    )
