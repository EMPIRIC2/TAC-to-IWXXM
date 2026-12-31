"""Write the clouds and the vertical visibility."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3.namespaces import (
    CLOUD_HREF,
    CLOUD_TYPE_HREF,
    NIL_INAPPLICABLE,
    NIL_NCD,
    NIL_NOT_OBS,
    NIL_NSC,
)


def cloud_block(ir: dict[str, Any]) -> str:
    """
    Write the clouds or the vertical visibility.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        XML text, or an empty text when the report has no such group.

    Examples
    --------
    >>> cloud_block({"nsc": True}).strip()
    '<iwxxm:cloud xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"/>'
    """
    if ir.get("nsc"):
        return f'      <iwxxm:cloud xsi:nil="true" nilReason="{NIL_NSC}"/>\n'
    if ir.get("ncd"):
        return f'      <iwxxm:cloud xsi:nil="true" nilReason="{NIL_NCD}"/>\n'
    vertical = vertical_visibility_xml(ir)
    if vertical:
        return f"""      <iwxxm:cloud>
        <iwxxm:AerodromeCloud>
{vertical}
        </iwxxm:AerodromeCloud>
      </iwxxm:cloud>
"""
    clouds_raw = ir.get("clouds")
    layers: list[dict[str, Any]] = []
    if isinstance(clouds_raw, list) and clouds_raw:
        cloud_items = cast(list[Any], clouds_raw)
        layers.extend(cast(dict[str, Any], item) for item in cloud_items if isinstance(item, dict))
    if not layers:
        return ""
    joined = "\n".join(cloud_layer_xml(layer) for layer in layers)
    return f"""      <iwxxm:cloud>
        <iwxxm:AerodromeCloud>
{joined}
        </iwxxm:AerodromeCloud>
      </iwxxm:cloud>
"""


def cloud_layer_xml(layer: dict[str, Any]) -> str:
    """
    Write one cloud layer of an observation or of a trend.

    Parameters
    ----------
    layer : dict[str, Any]
        Amount, base and type. A ``..._not_observable`` flag gives a nil.

    Returns
    -------
    str
        One ``iwxxm:layer`` element.
    """
    if layer.get("amount_not_observable"):
        amount = f'<iwxxm:amount xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    else:
        amount = f'<iwxxm:amount xlink:href="{escape(CLOUD_HREF.format(amt=layer["amount"]))}"/>'
    if layer.get("base_not_observable"):
        base = f'<iwxxm:base uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    elif layer.get("base_inapplicable"):
        base = f'<iwxxm:base uom="N/A" xsi:nil="true" nilReason="{NIL_INAPPLICABLE}"/>'
    else:
        base = f'<iwxxm:base uom="[ft_i]">{layer["base_ft"]}</iwxxm:base>'
    kind = ""
    if layer.get("cloud_type_not_observable"):
        kind = f'\n              <iwxxm:cloudType xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    elif layer.get("cloud_type"):
        href = escape(CLOUD_TYPE_HREF.format(ctype=str(layer["cloud_type"])))
        kind = f'\n              <iwxxm:cloudType xlink:href="{href}"/>'
    return f"""          <iwxxm:layer>
            <iwxxm:CloudLayer>
              {amount}
              {base}{kind}
            </iwxxm:CloudLayer>
          </iwxxm:layer>"""


def vertical_visibility_xml(sky: dict[str, Any]) -> str:
    """
    Write the vertical visibility of an observation or of a trend.

    Parameters
    ----------
    sky : dict[str, Any]
        Observation or trend.

    Returns
    -------
    str
        One ``iwxxm:verticalVisibility`` element, or an empty string.
    """
    if sky.get("vertical_visibility_not_observable"):
        return f'          <iwxxm:verticalVisibility uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    if sky.get("vertical_visibility_ft") is None:
        return ""
    return (
        f'          <iwxxm:verticalVisibility uom="[ft_i]">{sky["vertical_visibility_ft"]}</iwxxm:verticalVisibility>'
    )


__all__ = ["cloud_block", "cloud_layer_xml", "vertical_visibility_xml"]
