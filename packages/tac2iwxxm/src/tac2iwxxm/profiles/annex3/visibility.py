"""Write the visibility and the runway visual range."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.code_lists import NIL_MISSING, NIL_NOT_OBS


def visibility_block(ir: dict[str, Any]) -> str:
    """
    Write the visibility.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        XML text.

    Examples
    --------
    >>> visibility_block({"visibility_missing": True}).strip()
    '<iwxxm:visibility xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/missing"/>'
    """
    if ir.get("visibility_not_observable"):
        return f'      <iwxxm:visibility xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'
    if ir.get("visibility_missing"):
        return f'      <iwxxm:visibility xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
    vis_op = ""
    if ir.get("visibility_above"):
        vis_op = "\n          <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>"
    elif ir.get("visibility_below"):
        vis_op = "\n          <iwxxm:prevailingVisibilityOperator>BELOW</iwxxm:prevailingVisibilityOperator>"
    min_vis = ""
    if ir.get("min_visibility_m") is not None:
        min_vis = f'\n          <iwxxm:minimumVisibility uom="m">{ir["min_visibility_m"]}</iwxxm:minimumVisibility>'
        if ir.get("min_visibility_dir_deg") is not None:
            min_vis += (
                f'\n          <iwxxm:minimumVisibilityDirection uom="deg">'
                f"{ir['min_visibility_dir_deg']}</iwxxm:minimumVisibilityDirection>"
            )
    return f"""      <iwxxm:visibility>
        <iwxxm:AerodromeHorizontalVisibility>
          <iwxxm:prevailingVisibility uom="m">{ir["visibility_m"]}</iwxxm:prevailingVisibility>{vis_op}{min_vis}
        </iwxxm:AerodromeHorizontalVisibility>
      </iwxxm:visibility>
"""


def runway_range_block(ir: dict[str, Any]) -> str:
    """
    Write the runway visual range of each runway.

    Schematron needs the element when the visibility is below 1500 m or not known, so
    a report without the group then gets an empty one.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        XML text, or an empty text when the report has no group and needs none.

    Examples
    --------
    >>> runway_range_block({"visibility_m": 800}).strip()
    '<iwxxm:rvr xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/missing"/>'
    >>> runway_range_block({"visibility_m": 9999})
    ''
    """
    rvr_raw = ir.get("rvr")
    if not isinstance(rvr_raw, dict):
        # Guidance / Amd79 CWFD: when vis is missing/notObservable and no RVR group,
        # emit empty rvr with common/nil/missing (sensors absent / not reported).
        # Schematron METAR_SPECI.MeteorologicalAerodromeObservation-2 also requires
        # exists(iwxxm:rvr) whenever prevailing visibility is below 1500 m.
        vis_m = ir.get("visibility_m")
        low_vis = isinstance(vis_m, (int, float)) and float(vis_m) < 1500
        if ir.get("visibility_not_observable") or ir.get("visibility_missing") or low_vis:
            return f'      <iwxxm:rvr xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
        return ""
    first = cast(dict[str, Any], rvr_raw)
    parts = [_runway_visual_range(first, key=str(first["runway"]).lower())]
    more = cast(list[dict[str, Any]], ir.get("more_rvr") or [])
    for idx, entry in enumerate(more, start=2):
        parts.append(_runway_visual_range(entry, key=f"{idx}.{entry['runway']}".lower()))
    return "".join(parts)


def _runway_visual_range(rvr: dict[str, Any], *, key: str) -> str:
    """
    Write the visual range of one runway.

    Parameters
    ----------
    rvr : dict[str, Any]
        Runway, range and tendency.
    key : str
        Text that makes the identifiers unique in the report.

    Returns
    -------
    str
        One ``iwxxm:rvr`` element.
    """
    tend = str(rvr.get("tendency") or "")
    tend_attr = f' pastTendency="{tend}"' if tend else ""
    if rvr.get("not_observable"):
        mean_xml = f'          <iwxxm:meanRVR uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    elif rvr.get("variable"):
        # The schema has no place for the two ends of a range - emit midpoint mean for XSD shape.
        mid = round((int(rvr["min_m"]) + int(rvr["max_m"])) / 2)
        mean_xml = f'          <iwxxm:meanRVR uom="m">{mid}</iwxxm:meanRVR>'
    else:
        op = str(rvr.get("operator") or "")
        op_xml = f"\n          <iwxxm:meanRVROperator>{op}</iwxxm:meanRVROperator>" if op else ""
        mean_xml = f'          <iwxxm:meanRVR uom="m">{rvr["mean_m"]}</iwxxm:meanRVR>{op_xml}'
    return f"""      <iwxxm:rvr>
        <iwxxm:AerodromeRunwayVisualRange{tend_attr}>
{runway_xml(str(rvr["runway"]), key)}{mean_xml}
        </iwxxm:AerodromeRunwayVisualRange>
      </iwxxm:rvr>
"""


def runway_xml(runway: str, key: str) -> str:
    """
    Return the ``iwxxm:runway`` of a visual range or of a wind shear.

    Parameters
    ----------
    runway : str
        Runway designator.
    key : str
        Text that makes the identifiers unique in the report.

    Returns
    -------
    str
        One ``iwxxm:runway`` element.
    """
    rwy = escape(runway)
    return f"""          <iwxxm:runway>
            <aixm:RunwayDirection gml:id="rwy.{key}">
              <aixm:timeSlice>
                <aixm:RunwayDirectionTimeSlice gml:id="rwy.ts.{key}">
                  <gml:validTime/>
                  <aixm:interpretation>SNAPSHOT</aixm:interpretation>
                  <aixm:designator>{rwy}</aixm:designator>
                </aixm:RunwayDirectionTimeSlice>
              </aixm:timeSlice>
            </aixm:RunwayDirection>
          </iwxxm:runway>
"""


__all__ = ["runway_range_block", "runway_xml", "visibility_block"]
