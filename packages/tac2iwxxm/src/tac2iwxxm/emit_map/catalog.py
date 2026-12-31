"""Load the emit maps and lay the files of an operator over them."""

from __future__ import annotations

import os
from pathlib import Path
from typing import cast

import yaml

from tac2iwxxm.emit_map.map_parser import parse_emit_map
from tac2iwxxm.emit_map.plugins import PLUGIN_CACHE
from tac2iwxxm.models import EmitMap, EmitMapError
from tac2iwxxm.profile_registry import resolve_semantic_profile

ENV_EMIT_MAP_DIR = "TAC2IWXXM_EMIT_MAP_DIR"
_CATALOG_CACHE: dict[str, dict[str, EmitMap]] = {}


def _layer_overlay(raw: dict[str, object], mapped: EmitMap, catalog: dict[str, EmitMap]) -> EmitMap:
    """
    Internal helper ``_layer_overlay``.

    Parameters
    ----------
    raw : dict[str, object]
        Argument ``raw``.

    mapped : EmitMap
        Argument ``mapped``.

    catalog : dict[str, EmitMap]
        Argument ``catalog``.

    Returns
    -------
    EmitMap
        Return value.
    """
    extends = raw.get("extends")
    if extends is None:
        if not mapped.plugin or not mapped.profiles or not mapped.products:
            msg = f"{mapped.source_path}: new emit maps require profiles, products, and plugin"
            raise EmitMapError(msg)
        return mapped
    if not isinstance(extends, str) or not extends.strip():
        msg = f"{mapped.source_path}: extends must be a string when set"
        raise EmitMapError(msg)
    parent_id = extends.strip()
    parent = catalog.get(parent_id)
    if parent is None:
        msg = f"{mapped.source_path}: extends unknown emit map {parent_id!r}"
        raise EmitMapError(msg)
    return EmitMap(
        id=parent.id,
        profiles=mapped.profiles or parent.profiles,
        products=mapped.products or parent.products,
        iwxxm_versions=(mapped.iwxxm_versions if mapped.iwxxm_versions is not None else parent.iwxxm_versions),
        kind=mapped.kind,
        plugin=mapped.plugin or parent.plugin,
        source_path=mapped.source_path,
        pass_product=mapped.pass_product if "pass_product" in raw else parent.pass_product,
    )


def load_emit_map_catalog() -> dict[str, EmitMap]:
    """
    Load builtin emit maps plus optional ``TAC2IWXXM_EMIT_MAP_DIR`` overlays.

    Returns
    -------
    dict[str, EmitMap]
        Built-in emit maps, plus overlays from ``TAC2IWXXM_EMIT_MAP_DIR`` when that directory is set.
    """
    overlay_key = os.environ.get(ENV_EMIT_MAP_DIR, "").strip()
    cached = _CATALOG_CACHE.get(overlay_key)
    if cached is not None:
        return cached
    catalog: dict[str, EmitMap] = {}
    root = Path(__file__).resolve().parent.parent / "data" / "emit_maps"
    for entry in root.iterdir():
        name = entry.name
        if name.endswith((".yaml", ".yml")):
            text = entry.read_text(encoding="utf-8")
            mapped = parse_emit_map(yaml.safe_load(text), source_path=f"builtin:{name}")
            catalog[mapped.id] = mapped
    if overlay_key:
        overlay_path = Path(overlay_key)
        if not overlay_path.is_dir():
            msg = f"Emit map directory is not a folder: {overlay_path}"
            raise EmitMapError(msg)
        paths = sorted(overlay_path.glob("*.yaml")) + sorted(overlay_path.glob("*.yml"))
        for path in paths:
            raw_obj = yaml.safe_load(path.read_text(encoding="utf-8"))
            if not isinstance(raw_obj, dict):
                msg = f"{path.name} must be a mapping"
                raise EmitMapError(msg)
            raw = cast(dict[str, object], raw_obj)
            partial = "extends" in raw
            mapped = parse_emit_map(raw, source_path=str(path), partial=partial)
            layered = _layer_overlay(raw, mapped, catalog)
            catalog[layered.id] = layered
    _CATALOG_CACHE[overlay_key] = catalog
    return catalog


def resolve_emit_map(
    *,
    profile: str,
    product: str,
    iwxxm_version: str,
    catalog: dict[str, EmitMap] | None = None,
) -> EmitMap:
    """
    Return the emit map matching profile x product x pin.

    Parameters
    ----------
    profile : str
        Canonical semantic id (``ICAO_2025``) or emit-catalog key
        (``annex3``). Canonical ids remap to emit keys for YAML match (#1025).

    product : str
        Product name.

    iwxxm_version : str
        IWXXM release line.

    catalog : dict[str, EmitMap] | None, optional
        Catalog to search. ``None`` loads the default.

    Returns
    -------
    EmitMap
        The emit map matching profile x product x pin.
    """
    maps = catalog if catalog is not None else load_emit_map_catalog()
    product_u = product.upper()
    # Catalog YAML keys use emit ids (annex3); wire callers pass ICAO_2025 (#1025).
    resolved = resolve_semantic_profile(profile, allow_emit_key=True)
    profile_l = resolved.emit_key if resolved is not None else profile.strip().lower()
    matches: list[EmitMap] = []
    for mapped in maps.values():
        if profile_l not in {p.lower() for p in mapped.profiles}:
            continue
        if product_u not in mapped.products:
            continue
        if mapped.iwxxm_versions is not None and iwxxm_version not in mapped.iwxxm_versions:
            continue
        matches.append(mapped)
    if not matches:
        msg = f"no emit map for profile={profile!r} product={product_u!r} iwxxm_version={iwxxm_version!r}"
        raise EmitMapError(msg)
    # Prefer overlays (non-builtin) then stable id order.
    matches.sort(key=lambda m: (m.source_path.startswith("builtin:"), m.id, m.source_path))
    return matches[0]


def clear_emit_map_catalog_cache() -> None:
    """
    Drop cached catalogs (tests / overlay env changes).
    """
    _CATALOG_CACHE.clear()
    PLUGIN_CACHE.clear()


def check_emit_map_overlay_dir(directory: Path | str) -> None:
    """
    Fail-closed load of emit-map YAML overlays in ``directory``.

    Parameters
    ----------
    directory : Path | str
        Directory of overlay files.
    """
    path = Path(directory)
    if not path.is_dir():
        msg = f"emit map overlay directory is not a folder: {path}"
        raise EmitMapError(msg)
    previous = os.environ.get(ENV_EMIT_MAP_DIR)
    os.environ[ENV_EMIT_MAP_DIR] = str(path)
    clear_emit_map_catalog_cache()
    try:
        load_emit_map_catalog()
    finally:
        if previous is None:
            os.environ.pop(ENV_EMIT_MAP_DIR, None)
        else:
            os.environ[ENV_EMIT_MAP_DIR] = previous
        clear_emit_map_catalog_cache()


__all__ = [
    "ENV_EMIT_MAP_DIR",
    "check_emit_map_overlay_dir",
    "clear_emit_map_catalog_cache",
    "load_emit_map_catalog",
    "resolve_emit_map",
]
