"""Write the XML of a report with the function that its emit map names."""

from __future__ import annotations

from typing import Any

from tac2iwxxm.emit_map.catalog import resolve_emit_map
from tac2iwxxm.emit_map.plugins import resolve_python_plugin
from tac2iwxxm.models import EmitMap


def emit_with_map(
    ir: dict[str, Any],
    *,
    product: str,
    profile: str,
    iwxxm_version: str,
    catalog: dict[str, EmitMap] | None = None,
) -> str:
    """
    Resolve emit map and invoke its python plugin.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    product : str
        Product name.

    profile : str
        Semantic profile id.

    iwxxm_version : str
        IWXXM release line.

    catalog : dict[str, EmitMap] | None, optional
        Catalog to search. ``None`` loads the default.

    Returns
    -------
    str
        XML returned by the mapped plugin.
    """
    mapped = resolve_emit_map(
        profile=profile,
        product=product,
        iwxxm_version=iwxxm_version,
        catalog=catalog,
    )
    fn = resolve_python_plugin(mapped.plugin)
    if mapped.pass_product:
        return fn(ir, product=product, iwxxm_version=iwxxm_version)
    return fn(ir, iwxxm_version=iwxxm_version)


__all__ = ["emit_with_map"]
