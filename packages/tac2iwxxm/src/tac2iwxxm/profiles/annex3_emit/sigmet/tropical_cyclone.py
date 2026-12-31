"""Write the tropical cyclone of a SIGMET."""

from __future__ import annotations

import re
from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.sigmet.hazard_times import time_near_validity_start


def cyclone_position_text(lat: float, lon: float) -> str:
    """
    Write a position with two decimals, or with up to four when two are not exact.

    Parameters
    ----------
    lat : float
        Latitude in degrees.
    lon : float
        Longitude in degrees.

    Returns
    -------
    str
        Latitude and longitude.

    Examples
    --------
    >>> cyclone_position_text(27.1, -73.7125)
    '27.10 -73.7125'
    """

    def _one(value: float) -> str:
        """
        Internal helper ``_one``.

        Parameters
        ----------
        value : float
            Argument ``value``.

        Returns
        -------
        str
            Return value.
        """
        two = f"{value:.2f}"
        if abs(value - float(two)) < 1e-9:
            return two
        return f"{value:.4f}".rstrip("0").rstrip(".")

    return f"{_one(lat)} {_one(lon)}"


def sigmet_tropical_cyclone_xml(ir: dict[str, Any]) -> str:
    """
    Write the name of a tropical cyclone.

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
    >>> "<metce:name>GLORIA</metce:name>" in sigmet_tropical_cyclone_xml({"tropical_cyclone_name": "GLORIA"})
    True
    """
    # The schema says to write "NN" when the cyclone has no name.
    name = str(ir.get("tropical_cyclone_name") or "NN")
    slug = re.sub(r"[^a-z0-9]+", "", name.lower()) or "tc"
    return f"""
  <iwxxm:tropicalCyclone>
    <metce:TropicalCyclone gml:id="tc.{slug}">
      <metce:name>{escape(name.strip())}</metce:name>
    </metce:TropicalCyclone>
  </iwxxm:tropicalCyclone>
"""


def sigmet_tc_position_xml(ir: dict[str, Any], *, gid: str) -> str:
    """
    Write the observed position of a tropical cyclone.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.
    gid : str
        Identifier of the point.

    Returns
    -------
    str
        XML text.

    Examples
    --------
    >>> "<gml:pos>27.10 -73.10</gml:pos>" in sigmet_tc_position_xml({"tropical_cyclone_position": {"lat": 27.1, "lon": -73.1}}, gid="p1")
    True
    """
    pos = ir.get("tropical_cyclone_position")
    if not isinstance(pos, dict) or "lat" not in pos or "lon" not in pos:
        # Schematron SIGMETEvolvingCondition-5 asks for the element in every cyclone SIGMET.
        return """
              <iwxxm:tropicalCyclonePosition nilReason="http://codes.wmo.int/common/nil/missing"/>"""
    lat = float(cast(dict[str, Any], pos)["lat"])
    lon = float(cast(dict[str, Any], pos)["lon"])
    pos_txt = cyclone_position_text(lat, lon)
    return f"""
              <iwxxm:tropicalCyclonePosition>
                <gml:Point gml:id="{gid}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                  <gml:pos>{pos_txt}</gml:pos>
                </gml:Point>
              </iwxxm:tropicalCyclonePosition>"""


def sigmet_tc_forecast_xml(ir: dict[str, Any], *, fir: str, begin: str) -> str:
    """
    Write the forecast position of a tropical cyclone.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.
    fir : str
        Location indicator of the flight information region.
    begin : str
        Start of the valid period.

    Returns
    -------
    str
        XML text, or an empty text when the report has no such group.

    Examples
    --------
    >>> xml = sigmet_tc_forecast_xml(
    ...     {"tropical_cyclone_forecast": {"lat": 28.5, "lon": -73.75, "hhmm": "2200"}},
    ...     fir="YUCC",
    ...     begin="2026-12-30T16:00:00Z",
    ... )
    >>> "2026-12-30T22:00:00Z" in xml
    True
    """
    fcst = ir.get("tropical_cyclone_forecast")
    if not isinstance(fcst, dict) or "lat" not in fcst or "lon" not in fcst:
        return ""
    f = cast(dict[str, Any], fcst)
    lat = float(f["lat"])
    lon = float(f["lon"])
    pos_txt = cyclone_position_text(lat, lon)
    fcst_time = time_near_validity_start(begin, str(f["hhmm"]), after=True)
    return f"""
      <iwxxm:forecastPositionAnalysis>
        <iwxxm:SIGMETPositionCollection gml:id="fcst.pos.{fir.lower()}">
          <iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="t.fcst.{fir.lower()}">
              <gml:timePosition>{fcst_time}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>
          <iwxxm:member>
            <iwxxm:SIGMETPosition gml:id="fcst.cond.{fir.lower()}">
              <iwxxm:tropicalCyclonePosition>
                <gml:Point gml:id="fcst.tc.pos.{fir.lower()}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                  <gml:pos>{pos_txt}</gml:pos>
                </gml:Point>
              </iwxxm:tropicalCyclonePosition>
              <iwxxm:geometry nilReason="http://codes.wmo.int/common/nil/inapplicable"/>
            </iwxxm:SIGMETPosition>
          </iwxxm:member>
        </iwxxm:SIGMETPositionCollection>
      </iwxxm:forecastPositionAnalysis>"""


__all__ = ["cyclone_position_text", "sigmet_tc_forecast_xml", "sigmet_tc_position_xml", "sigmet_tropical_cyclone_xml"]
