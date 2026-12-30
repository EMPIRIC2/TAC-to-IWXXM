"""Split part body (exec'd into package namespace) — freezing levels of an AIRMET."""

from __future__ import annotations


def _flight_level_layer_xml(alt: str, gml_id: str) -> str:
    """
    Height of a freezing level.

    Parameters
    ----------
    alt : str
        Flight level, or ``SFC``.
    gml_id : str
        Identifier of the element.

    Returns
    -------
    str
        ``flightLevel`` element.
    """
    if alt.upper() == "SFC":
        limits = "<aixm:lowerLimit>GND</aixm:lowerLimit><aixm:lowerLimitReference>SFC</aixm:lowerLimitReference>"
    else:
        limits = (
            f'<aixm:upperLimit uom="FL">{int(alt)}</aixm:upperLimit>'
            "<aixm:upperLimitReference>STD</aixm:upperLimitReference>"
        )
    return f'<iwxxm-us:flightLevel gml:id="{gml_id}">{limits}</iwxxm-us:flightLevel>'


def _inline_freezing_levels_xml(lo: int, hi: int, *, prefix: str) -> str:
    """
    Lowest and highest freezing level of one area, such as ``FRZLVL 060-100``.

    Parameters
    ----------
    lo : int
        Lowest flight level.
    hi : int
        Highest flight level.
    prefix : str
        Start of the identifiers.

    Returns
    -------
    str
        Two ``freezingLevel`` elements.
    """
    return "".join(
        f"""
                  <iwxxm-us:freezingLevel>
                    {_flight_level_layer_xml(str(level), f"fl.{prefix}.{end}")}
                    <iwxxm-us:multipleLevels>true</iwxxm-us:multipleLevels>
                  </iwxxm-us:freezingLevel>"""
        for end, level in (("lo", lo), ("hi", hi))
    )


def _freezing_level_isopleth_xml(isopleth: dict[str, Any], idx: int, *, multiple: bool) -> str:
    """
    One freezing level and the places where it is.

    Parameters
    ----------
    isopleth : dict[str, Any]
        ``alt``, with ``pos_list`` and ``closed`` when the places are known.
    idx : int
        Number of the element, used in its identifier.
    multiple : bool
        True for ``MULT FRZLVL``.

    Returns
    -------
    str
        ``isopleth`` element.
    """
    boundary = ""
    if isopleth.get("pos_list"):
        name = "closedBoundary" if isopleth["closed"] else "openBoundary"
        boundary = f"""
          <iwxxm-us:{name}>
            <gml:posList srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">{isopleth["pos_list"]}</gml:posList>
          </iwxxm-us:{name}>"""
    return f"""        <iwxxm-us:isopleth>
          {_flight_level_layer_xml(str(isopleth["alt"]), f"fl.isopleth.{idx}")}
          <iwxxm-us:multipleLevels>{str(multiple).lower()}</iwxxm-us:multipleLevels>{boundary}
        </iwxxm-us:isopleth>"""


def _airmet_freezing_level_forecast_extension(ir: dict[str, Any]) -> str:
    """
    Freezing level forecast of the whole AIRMET, from the part that starts with ``FRZLVL...``.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    Returns
    -------
    str
        ``extension`` element, or ``""`` when no freezing level is known.
    """
    section_raw = ir.get("frzlvl_section")
    if not isinstance(section_raw, dict):
        return ""
    section = cast(dict[str, Any], section_raw)
    levels: list[tuple[dict[str, Any], bool]] = []
    if "ranging_to" in section:
        levels += [({"alt": section["ranging_from"]}, False), ({"alt": section["ranging_to"]}, False)]
    if section.get("multiple_levels"):
        levels += [({"alt": section[end], **section["multi_boundary"]}, True) for end in ("multi_lo", "multi_hi")]
    levels += [(isopleth, False) for isopleth in section["isopleths"]]
    if not levels:
        return ""
    from tac2iwxxm.time_anchor import iso_stamp

    begin, end = (
        iso_stamp(
            ir,
            int(ir[f"valid_{edge}_day"]),
            int(ir[f"valid_{edge}_hour"]),
            int(ir[f"valid_{edge}_minute"]),
            legacy="2014-05",
            period_start_day=int(ir["valid_from_day"]),
        )
        for edge in ("from", "to")
    )
    members = "\n".join(
        _freezing_level_isopleth_xml(level, idx, multiple=multiple)
        for idx, (level, multiple) in enumerate(levels, start=1)
    )
    return f"""  <iwxxm:extension>
    <iwxxm-us:FreezingLevelForecast>
      <iwxxm-us:validTimeSubPeriod>
        <gml:TimePeriod gml:id="t.frzlvl">
          <gml:beginPosition>{begin}</gml:beginPosition>
          <gml:endPosition>{end}</gml:endPosition>
        </gml:TimePeriod>
      </iwxxm-us:validTimeSubPeriod>
{members}
    </iwxxm-us:FreezingLevelForecast>
  </iwxxm:extension>
"""
