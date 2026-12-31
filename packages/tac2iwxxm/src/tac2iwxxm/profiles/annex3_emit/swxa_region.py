"""Annex-3 profile XML writers - regions of a space weather advisory."""

# pyright: reportWildcardImportFromLibrary=false

from __future__ import annotations

import math

from tac2iwxxm.profiles.annex3_emit.xml_values import format_coordinate

# Approximate lat bands / circles for SpaceWxLocation codes (vendor spacewx-A7-*).
_SWXA_BANDS: dict[str, str] = {
    "HNH": "60 180\n                                                                90 180\n                                                                90 -180\n                                                                60 -180\n                                                                60 180",
    "MNH": "30 180\n                                                                60 180\n                                                                60 -180\n                                                                30 -180\n                                                                30 180",
    "EQN": "00 180\n                                                                30 180\n                                                                30 -180\n                                                                00 -180\n                                                                00 180",
    "EQS": "-30 180\n                                                                00 180\n                                                                00 -180\n                                                                -30 -180\n                                                                -30 180",
    "MSH": "-60 180\n                                                                -30 180\n                                                                -30 -180\n                                                                -60 -180\n                                                                -60 180",
    "HSH": "-90 180\n                                                                -60 180\n                                                                -60 -180\n                                                                -90 -180\n                                                                -90 180",
}
_SWXA_BAND_LATITUDES: dict[str, tuple[float, float]] = {
    "HNH": (60, 90),
    "MNH": (30, 60),
    "EQN": (0, 30),
    "EQS": (-30, 0),
    "MSH": (-60, -30),
    "HSH": (-90, -60),
}
_SWXA_CIRCLES: dict[str, tuple[str, int]] = {
    "DAYLIGHT_SIDE": ("-16.71 70.94", 10100),
    "DAYSIDE": ("-16.71 70.94", 10100),
    "NIGHTSIDE": ("9999 9999", 10100),
}


def _swxa_location_code(loc: str, iwxxm_version: str) -> str:
    """
    Return the SpaceWxLocation code-list entry that the IWXXM release accepts.

    Parameters
    ----------
    loc : str
        Location from the IR.
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    str
        ``DAYSIDE`` in IWXXM 2025-2 and ``DAYLIGHT_SIDE`` in earlier releases;
        other codes are the same in every release.

    Examples
    --------
    >>> _swxa_location_code("DAYSIDE", "2023-1")
    'DAYLIGHT_SIDE'
    >>> _swxa_location_code("daylight_side", "2025-2")
    'DAYSIDE'
    >>> _swxa_location_code("HNH", "2025-2")
    'HNH'
    """
    code = loc.upper()
    if code in {"DAYSIDE", "DAYLIGHT_SIDE"}:
        return "DAYSIDE" if iwxxm_version == "2025-2" else "DAYLIGHT_SIDE"
    return code


def _band_ring(code: str, west: float, east: float) -> list[tuple[float, float]]:
    """
    Return the outline of a latitude band between two longitudes.

    Parameters
    ----------
    code : str
        SpaceWxLocation code of the band.
    west : float
        Longitude where the band starts, going east.
    east : float
        Longitude where the band ends.

    Returns
    -------
    list[tuple[float, float]]
        Closed ring. A point at least every 90 degrees keeps the direction of each edge clear.

    Examples
    --------
    >>> _band_ring("HNH", 120, -60)
    [(60, 120), (90, 120), (90, -150.0), (90, -60), (60, -60), (60, -150.0), (60, 120)]
    """
    low, high = _SWXA_BAND_LATITUDES[code]
    width = (east - west) % 360
    steps = max(1, math.ceil(width / 90))
    longitudes = [(west + width * step / steps + 180) % 360 - 180 for step in range(1, steps)]
    top = [(high, lon) for lon in (west, *longitudes, east)]
    bottom = [(low, lon) for lon in (east, *reversed(longitudes), west)]
    return [(low, west), *top, *bottom]


def swxa_region_xml(
    loc: str,
    *,
    slug: str,
    idx: int,
    iwxxm_version: str = "2025-2",
    lower_fl: int | None = None,
    polygon: list[tuple[float, float]] | None = None,
    upper_fl: int | None = None,
    longitudes: tuple[float, float] | None = None,
) -> str:
    """
    Write one ``iwxxm:region`` with its airspace volume.

    Parameters
    ----------
    loc : str
        SpaceWxLocation code. Not used when ``polygon`` is given.
    slug : str
        Id part for the advisory centre.
    idx : int
        Region number in the analysis.
    iwxxm_version : str, optional
        IWXXM release line.
    lower_fl : int | None, optional
        Flight level of ``ABV FLnnn``.
    polygon : list[tuple[float, float]] | None, optional
        Points of a region given by coordinates.
    upper_fl : int | None, optional
        Upper flight level of ``FLnnn-nnn``.
    longitudes : tuple[float, float] | None, optional
        West and east limit of a latitude band.

    Returns
    -------
    str
        Region XML. A coordinate region has a nil ``locationIndicator``.
    """
    code = _swxa_location_code(loc, iwxxm_version)
    href = f"http://codes.wmo.int/49-2/SpaceWxLocation/{code}"
    rid = f"swxa.reg.{slug}.{idx}"
    indicator = f'<iwxxm:locationIndicator xlink:href="{href}"/>'
    limits = ""
    if lower_fl is not None:
        upper = '<aixm:upperLimit uom="OTHER" xsi:nil="true" nilReason="unknown"/>'
        if upper_fl is not None:
            upper = f"""<aixm:upperLimit uom="FL">{upper_fl:03d}</aixm:upperLimit>
                                    <aixm:upperLimitReference>STD</aixm:upperLimitReference>"""
        limits = f"""
                                    {upper}
                                    <aixm:lowerLimit uom="FL">{lower_fl:03d}</aixm:lowerLimit>
                                    <aixm:lowerLimitReference>STD</aixm:lowerLimitReference>"""
    if polygon:
        indicator = '<iwxxm:locationIndicator xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/inapplicable"/>'
    elif longitudes and code in _SWXA_BAND_LATITUDES:
        polygon = _band_ring(code, *longitudes)
    if polygon:
        pos_list = "\n                                                                ".join(
            f"{format_coordinate(lat)} {format_coordinate(lon)}" for lat, lon in polygon
        )
        surface = f"""
                                        <aixm:Surface gml:id="{rid}.sfc" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                                            <gml:patches>
                                                <gml:PolygonPatch>
                                                    <gml:exterior>
                                                        <gml:LinearRing>
                                                            <gml:posList>
                                                                {pos_list}
                                                            </gml:posList>
                                                        </gml:LinearRing>
                                                    </gml:exterior>
                                                </gml:PolygonPatch>
                                            </gml:patches>
                                        </aixm:Surface>"""
    elif code in _SWXA_CIRCLES:
        pos, radius = _SWXA_CIRCLES[code]
        surface = f"""
                                        <aixm:Surface gml:id="{rid}.sfc" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                                            <gml:patches>
                                                <gml:PolygonPatch>
                                                    <gml:exterior>
                                                        <gml:Ring>
                                                            <gml:curveMember>
                                                                <gml:Curve gml:id="{rid}.curve">
                                                                    <gml:segments>
                                                                        <gml:CircleByCenterPoint numArc="1">
                                                                            <gml:pos>{pos}</gml:pos>
                                                                            <gml:radius uom="km">{radius}</gml:radius>
                                                                        </gml:CircleByCenterPoint>
                                                                    </gml:segments>
                                                                </gml:Curve>
                                                            </gml:curveMember>
                                                        </gml:Ring>
                                                    </gml:exterior>
                                                </gml:PolygonPatch>
                                            </gml:patches>
                                        </aixm:Surface>"""
    else:
        pos_list = _SWXA_BANDS.get(
            code,
            "90 180\n                                                                -90 180\n                                                                -90 -180\n                                                                90 -180\n                                                                90 180",
        )
        surface = f"""
                                        <aixm:Surface gml:id="{rid}.sfc" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                                            <gml:patches>
                                                <gml:PolygonPatch>
                                                    <gml:exterior>
                                                        <gml:LinearRing>
                                                            <gml:posList>
                                                                {pos_list}
                                                            </gml:posList>
                                                        </gml:LinearRing>
                                                    </gml:exterior>
                                                </gml:PolygonPatch>
                                            </gml:patches>
                                        </aixm:Surface>"""
    return f"""
                    <iwxxm:region>
                        <iwxxm:SpaceWeatherRegion gml:id="{rid}">
                            <iwxxm:location>
                                <aixm:AirspaceVolume gml:id="{rid}.vol">{limits}
                                    <aixm:horizontalProjection>{surface}
                                    </aixm:horizontalProjection>
                                </aixm:AirspaceVolume>
                            </iwxxm:location>
                            {indicator}
                        </iwxxm:SpaceWeatherRegion>
                    </iwxxm:region>"""
