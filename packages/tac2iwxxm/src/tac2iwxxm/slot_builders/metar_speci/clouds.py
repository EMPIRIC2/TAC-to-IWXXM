"""Read the clouds."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.unread_text import TacReader

# The schema limits, metarSpeci.xsd.
_MAX_CLOUD_LAYERS = 4


_CLOUD = re.compile(r"(?<![\w/])(?P<amt>FEW|SCT|BKN|OVC|///)(?P<base>\d{3}|///)(?P<ctype>CB|TCU|///)?(?![\w/])")
_VV = re.compile(r"(?<![\w/])VV(?P<vv>\d{3}|///)(?![\w/])")
_NSC = re.compile(r"\bNSC\b")
_NCD = re.compile(r"\bNCD\b")
_SKC_CLR = re.compile(r"\b(?:SKC|CLR)\b")


def _cloud_layer(group: re.Match[str]) -> dict[str, Any]:
    """
    Return one cloud layer.

    Parameters
    ----------
    group : re.Match[str]
        A match of ``_CLOUD``.

    Returns
    -------
    dict[str, Any]
        Amount, base and type. A solidus group gives a ``..._not_observable`` flag.
    """
    layer: dict[str, Any] = {}
    amount, base, kind = group.group("amt"), group.group("base"), group.group("ctype")
    if amount == "///":
        layer["amount_not_observable"] = True
    else:
        layer["amount"] = amount
    if base == "///":
        layer["base_not_observable"] = True
    else:
        layer["base_ft"] = int(base) * 100
    if kind == "///":
        layer["cloud_type_not_observable"] = True
    elif kind:
        layer["cloud_type"] = kind
    return layer


def _read_cloud_layers(reader: TacReader) -> list[dict[str, Any]]:
    """
    Read the cloud layers. The schema holds four, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.

    Returns
    -------
    list[dict[str, Any]]
        Cloud layers in text order.
    """
    layers: list[dict[str, Any]] = []
    while len(layers) < _MAX_CLOUD_LAYERS and (group := reader.take(_CLOUD)) is not None:
        layers.append(_cloud_layer(group))
    return layers


def read_sky(reader: TacReader) -> dict[str, Any]:
    """
    Read the one sky state that the schema can hold: ``NSC``, ``NCD``, ``VV``, clear sky or layers.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.

    Returns
    -------
    dict[str, Any]
        Cloud fields, or an empty mapping.
    """
    if reader.take(_NSC) is not None:
        return {"nsc": True}
    if reader.take(_NCD) is not None:
        return {"ncd": True}
    vertical = reader.take(_VV)
    if vertical is not None:
        if vertical.group("vv") == "///":
            return {"vertical_visibility_not_observable": True}
        return {"vertical_visibility_ft": int(vertical.group("vv")) * 100}
    if reader.take(_SKC_CLR) is not None:
        # The WMO list of amounts has SKC and not CLR.
        return {"clouds": [{"amount": "SKC", "base_inapplicable": True}]}
    layers = _read_cloud_layers(reader)
    return {"clouds": layers} if layers else {}


def note_cloud_details(ir: dict[str, Any]) -> None:
    """
    Add the cloud fields that the soft preview uses.

    Parameters
    ----------
    ir : dict[str, Any]
        Observation with its ``clouds``.
    """
    layers = ir.setdefault("clouds", [])
    if any(layer.get("base_not_observable") for layer in layers):
        ir["cloud_height_incomplete"] = True
    if any(layer.get("amount_not_observable") for layer in layers):
        ir["cloud_amount_not_observable"] = True


__all__ = ["note_cloud_details", "read_sky"]
