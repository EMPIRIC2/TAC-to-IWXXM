"""Find the function that writes a product."""

from __future__ import annotations

import importlib
from collections.abc import Callable
from typing import Any, cast

from tac2iwxxm.models import EmitMapError

EmitFn = Callable[..., str]
PLUGIN_CACHE: dict[str, EmitFn] = {}


def resolve_python_plugin(ref: str) -> EmitFn:
    """
    Import the function that an emit map names.

    Parameters
    ----------
    ref : str
        Reference in the form ``python:module:function``.

    Returns
    -------
    EmitFn
        The function.

    Examples
    --------
    >>> resolve_python_plugin("python:tac2iwxxm.profiles.annex3_emit:emit_taf_annex3").__name__
    'emit_taf_annex3'
    """
    cached = PLUGIN_CACHE.get(ref)
    if cached is not None:
        return cached
    if not ref.startswith("python:"):
        msg = f"plugin ref must start with python:: {ref!r}"
        raise EmitMapError(msg)
    rest = ref[len("python:") :]
    if ":" not in rest:
        msg = f"plugin ref must be python:module:attr: {ref!r}"
        raise EmitMapError(msg)
    module_name, _, attr = rest.rpartition(":")
    if not module_name or not attr:
        msg = f"plugin ref must be python:module:attr: {ref!r}"
        raise EmitMapError(msg)
    module = importlib.import_module(module_name)
    fn = getattr(module, attr, None)
    if not callable(fn):
        msg = f"emit plugin not callable: {ref!r}"
        raise EmitMapError(msg)
    resolved = cast(EmitFn, fn)
    PLUGIN_CACHE[ref] = resolved
    return resolved


def emit_plugin_sentinel(
    ir: dict[str, Any],
    *,
    iwxxm_version: str,
    product: str = "",
) -> str:
    """
    Overlay-only emit plugin that returns a marker instead of IWXXM XML.

    Used by TC-EVYRY-003 to prove a ``plugin:`` swap changes output. Not a
    product builder.

    Parameters
    ----------
    ir : dict
        Ignored.

    iwxxm_version : str
        Pin copied into the marker.

    product : str, optional
        Product copied into the marker when the map sets ``pass_product``.

    Returns
    -------
    str
        Marker text that is not an IWXXM document.
    """
    del ir
    return f"sentinel:{product}:{iwxxm_version}"


__all__ = ["PLUGIN_CACHE", "resolve_python_plugin"]
