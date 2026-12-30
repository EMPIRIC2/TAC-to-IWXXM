"""Resolve convert IR source (legacy parser vs pack-IR path)."""

from __future__ import annotations

import os
from typing import Literal

IrSource = Literal["legacy", "pack"]

IR_SOURCE_ENV = "TAC2IWXXM_CONVERT_IR_SOURCE"
# Core products default to pack IR after EV-pack-fill-delete-gate (D-PFDG-05/T5).
_PACK_DEFAULT_PRODUCTS = frozenset({"METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "VAA", "TCA", "SWXA", "VONA"})


def resolve_ir_source(
    product: str,
    *,
    ir_source: str | None = None,
) -> IrSource:
    """
    Choose legacy parser IR or pack-IR mapping.

    Parameters
    ----------
    product : str
        Convert product id.

    ir_source : str | None, optional
        Explicit ``legacy``, ``pack``, or ``auto``. ``None`` reads the env
        (default ``auto``).

    Returns
    -------
    IrSource
        ``legacy`` or ``pack``.
    """
    raw = (ir_source if ir_source is not None else os.environ.get(IR_SOURCE_ENV, "auto")).strip().lower()
    if raw in {"legacy", "pack"}:
        return raw  # type: ignore[return-value]
    if raw not in {"", "auto"}:
        msg = f"ir_source must be legacy, pack, or auto, got {raw!r}"
        raise ValueError(msg)
    if product.upper() in _PACK_DEFAULT_PRODUCTS:
        return "pack"
    return "legacy"


def ir_source_is_explicit_pack(ir_source: str | None) -> bool:
    """
    Return whether the caller or the environment asks for the pack-IR path by name.

    Parameters
    ----------
    ir_source : str | None
        Value passed to ``convert``. ``None`` reads the environment variable.

    Returns
    -------
    bool
        True for ``pack``. False for ``legacy``, ``auto`` or no value.

    Examples
    --------
    >>> ir_source_is_explicit_pack(ir_source="pack")
    True
    >>> ir_source_is_explicit_pack(ir_source="auto")
    False
    """
    if ir_source is not None:
        return ir_source.strip().lower() == "pack"
    return os.environ.get(IR_SOURCE_ENV, "").strip().lower() == "pack"


__all__ = ["IR_SOURCE_ENV", "IrSource", "ir_source_is_explicit_pack", "resolve_ir_source"]
