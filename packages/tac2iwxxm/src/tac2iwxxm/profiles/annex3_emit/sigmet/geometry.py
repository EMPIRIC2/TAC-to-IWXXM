"""Write the area of a SIGMET and its levels."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.sigmet.header import sigmet_root_name
from tac2iwxxm.profiles.annex3_emit.sigmet.wmo_examples import wmo_multi_location_va_pos_list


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


def sigmet_geometry_xml(
    ir: dict[str, Any],
    *,
    fir: str,
    gid: str | None = None,
    geometry: dict[str, Any] | None = None,
    include_limits: bool = True,
    wmo_multi_location_va_ring: bool = False,
) -> str:
    """
    Write the area and the levels of a hazard.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.
    fir : str
        Location indicator of the flight information region.
    gid : str | None, optional
        End of each identifier. The default is ``fir``.
    geometry : dict[str, Any] | None, optional
        Area to write in place of the area in ``ir``.
    include_limits : bool, optional
        False to leave out the levels.
    wmo_multi_location_va_ring : bool, optional
        True to write the points as the WMO example with two locations does.

    Returns
    -------
    str
        XML text.

    Examples
    --------
    >>> "nothingOfOperationalSignificance" in sigmet_geometry_xml({"no_va_exp": True}, fir="TTZP")
    True
    """
    if ir.get("no_va_exp") and geometry is None:
        return """
              <iwxxm:geometry nilReason="http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"/>"""

    suffix = gid if gid is not None else fir.lower()
    geom = geometry if geometry is not None else ir.get("geometry")
    limits = _vertical_limits_xml(ir) if include_limits else ""

    if isinstance(geom, dict):
        g = cast(dict[str, Any], geom)
        if g.get("kind") in {"point", "circle"}:
            lat = float(g["lat"])
            lon = float(g["lon"])
            radius = int(g["radius_nm"]) if g.get("kind") == "circle" and "radius_nm" in g else 0
            radius_uom = "km" if g.get("radius_unit") == "KM" else "[nmi_i]"
            # TC SIGMET circles follow A6-2-TC pos formatting (#835); other products keep .4f.
            pos_txt = (
                cyclone_position_text(lat, lon)
                if sigmet_root_name(ir) == "TropicalCycloneSIGMET"
                else f"{lat:.4f} {lon:.4f}"
            )
            return f"""
              <iwxxm:geometry>
                <aixm:AirspaceVolume gml:id="vol.{suffix}">{limits}
                  <aixm:horizontalProjection>
                    <aixm:Surface gml:id="sfc.{suffix}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                      <gml:patches>
                        <gml:PolygonPatch>
                          <gml:exterior>
                            <gml:Ring>
                              <gml:curveMember>
                                <gml:Curve gml:id="curve.{suffix}">
                                  <gml:segments>
                                    <gml:CircleByCenterPoint numArc="1">
                                      <gml:pos>{pos_txt}</gml:pos>
                                      <gml:radius uom="{radius_uom}">{radius}</gml:radius>
                                    </gml:CircleByCenterPoint>
                                  </gml:segments>
                                </gml:Curve>
                              </gml:curveMember>
                            </gml:Ring>
                          </gml:exterior>
                        </gml:PolygonPatch>
                      </gml:patches>
                    </aixm:Surface>
                  </aixm:horizontalProjection>
                </aixm:AirspaceVolume>
              </iwxxm:geometry>"""

        if g.get("kind") == "polygon":
            pos_list = str(g["pos_list"])
            if wmo_multi_location_va_ring:
                pos_list = wmo_multi_location_va_pos_list(pos_list)
            return f"""
              <iwxxm:geometry>
                <aixm:AirspaceVolume gml:id="vol.{suffix}">{limits}
                  <aixm:horizontalProjection>
                    <aixm:Surface gml:id="sfc.{suffix}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                      <gml:patches>
                        <gml:PolygonPatch>
                          <gml:exterior>
                            <gml:LinearRing>
                              <gml:posList>{escape(pos_list)}</gml:posList>
                            </gml:LinearRing>
                          </gml:exterior>
                        </gml:PolygonPatch>
                      </gml:patches>
                    </aixm:Surface>
                  </aixm:horizontalProjection>
                </aixm:AirspaceVolume>
              </iwxxm:geometry>"""

    if limits:
        return f"""
              <iwxxm:geometry>
                <aixm:AirspaceVolume gml:id="vol.{suffix}">{limits}
                </aixm:AirspaceVolume>
              </iwxxm:geometry>"""

    return """
              <iwxxm:geometry nilReason="http://codes.wmo.int/common/nil/missing"/>"""


def _vertical_limits_xml(ir: dict[str, Any]) -> str:
    """
    Vertical limits of an area as AIXM elements.

    Parameters
    ----------
    ir : dict[str, Any]
        Area with its limits, as flight levels, feet or metres.

    Returns
    -------
    str
        Limit elements, or ``""`` when no upper limit is known.
    """

    def _limit(name: str, value: object, uom: str) -> str:
        """
        One limit and its reference.

        Parameters
        ----------
        name : str
            ``upperLimit`` or ``lowerLimit``.
        value : object
            Number.
        uom : str
            ``FL``, ``FT`` or ``M``.

        Returns
        -------
        str
            Two elements.
        """
        reference = "STD" if uom == "FL" else "MSL"
        return f"""
              <aixm:{name} uom="{uom}">{value}</aixm:{name}>
              <aixm:{name}Reference>{reference}</aixm:{name}Reference>"""

    if ir.get("upper_ft") is not None:
        limits = _limit("upperLimit", ir["upper_ft"], str(ir["upper_unit"]))
    else:
        upper_fl = ir["upper_fl"] if ir.get("upper_fl") is not None else ir.get("top_fl")
        if upper_fl is None:
            return ""
        limits = _limit("upperLimit", int(upper_fl), "FL")
    surface = ir.get("lower_surface")
    if surface in {"SFC", "GND"}:
        return f"""{limits}
              <aixm:lowerLimit>GND</aixm:lowerLimit>
              <aixm:lowerLimitReference>SFC</aixm:lowerLimitReference>"""
    if surface == "FRZLVL":
        inline_lo = ir.get("inline_frzlvl_lo")
        return limits if inline_lo is None else limits + _limit("lowerLimit", int(inline_lo), "FL")
    if ir.get("lower_ft") is not None:
        return limits + _limit("lowerLimit", ir["lower_ft"], str(ir.get("lower_unit", "FT")).upper())
    if ir.get("lower_fl") is not None:
        return limits + _limit("lowerLimit", int(ir["lower_fl"]), "FL")
    if ir.get("top_qualifier") == "ABV":
        # WMO Guidance / airmet-A6-1a-TS: TOP ABV → maximumLimit nil unknown.
        return f"""{limits}
              <aixm:maximumLimit xsi:nil="true" nilReason="unknown"/>"""
    if ir.get("top_qualifier") == "BLW":
        return f"""{limits}
              <aixm:minimumLimit xsi:nil="true" nilReason="unknown"/>"""
    return limits


__all__ = ["cyclone_position_text", "sigmet_geometry_xml"]
