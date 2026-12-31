"""Read one emit map from its YAML values."""

from __future__ import annotations

from typing import cast

from tac2iwxxm.models import EmitMap, EmitMapError


def _optional_string_list(value: object, *, label: str) -> tuple[str, ...] | None:
    """
    Internal helper ``_optional_string_list``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    label : str
        Argument ``label``.

    Returns
    -------
    tuple[str, ...] | None
        Return value.
    """
    if value is None:
        return None
    if not isinstance(value, list) or not value:
        msg = f"{label} must be a non-empty list when set"
        raise EmitMapError(msg)
    out: list[str] = []
    for item in cast(list[object], value):
        if not isinstance(item, str) or not item.strip():
            msg = f"{label} entries must be non-empty strings"
            raise EmitMapError(msg)
        out.append(item.strip())
    return tuple(out)


def _require_string_list(value: object, *, label: str) -> tuple[str, ...]:
    """
    Internal helper ``_require_string_list``.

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
    got = _optional_string_list(value, label=label)
    if got is None:
        msg = f"{label} is required"
        raise EmitMapError(msg)
    return got


def parse_emit_map(raw: object, *, source_path: str, partial: bool = False) -> EmitMap:
    """
    Check the YAML values of an emit map and make an ``EmitMap``.

    Parameters
    ----------
    raw : object
        Values read from the YAML file.
    source_path : str
        File name for the error text.
    partial : bool, optional
        True when a file may leave out values that it does not change.

    Returns
    -------
    EmitMap
        The emit map.

    Examples
    --------
    >>> parse_emit_map({"id": "taf"}, source_path="taf.yaml", partial=True).id
    'taf'
    """
    if not isinstance(raw, dict):
        msg = f"{source_path}: emit map must be a mapping"
        raise EmitMapError(msg)
    data = cast(dict[str, object], raw)
    map_id = data.get("id")
    if not isinstance(map_id, str) or not map_id.strip():
        msg = f"{source_path}: id is required"
        raise EmitMapError(msg)
    kind = data.get("kind", "python_plugin")
    if kind != "python_plugin":
        msg = f"{source_path}: kind must be python_plugin (got {kind!r})"
        raise EmitMapError(msg)
    plugin_raw = data.get("plugin")
    plugin = ""
    if plugin_raw is not None:
        if not isinstance(plugin_raw, str) or not plugin_raw.strip():
            msg = f"{source_path}: plugin must be a non-empty string when set"
            raise EmitMapError(msg)
        plugin = plugin_raw.strip()
    elif not partial:
        msg = f"{source_path}: plugin is required"
        raise EmitMapError(msg)
    versions_raw = data.get("iwxxm_versions")
    versions: tuple[str, ...] | None
    versions = None if versions_raw is None else _require_string_list(versions_raw, label="iwxxm_versions")
    if partial:
        profiles = _optional_string_list(data.get("profiles"), label="profiles") or ()
        products_opt = _optional_string_list(data.get("products"), label="products")
        products = tuple(p.upper() for p in products_opt) if products_opt else ()
    else:
        profiles = _require_string_list(data.get("profiles"), label="profiles")
        products = tuple(p.upper() for p in _require_string_list(data.get("products"), label="products"))
    pass_product_raw = data.get("pass_product", True)
    if not isinstance(pass_product_raw, bool):
        msg = f"{source_path}: pass_product must be a boolean when set"
        raise EmitMapError(msg)
    return EmitMap(
        id=map_id.strip(),
        profiles=profiles,
        products=products,
        iwxxm_versions=versions,
        kind="python_plugin",
        plugin=plugin,
        source_path=source_path,
        pass_product=pass_product_raw,
    )


__all__ = ["parse_emit_map"]
