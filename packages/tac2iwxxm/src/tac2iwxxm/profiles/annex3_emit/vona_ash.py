"""Annex-3 profile XML writers - heights, position and ash cloud of a VONA."""

from __future__ import annotations

import re
from typing import Any, cast
from xml.sax.saxutils import escape

_MET_FEATURE = "http://codes.wmo.int/iwxxm/MeteorologicalFeature"
_IWXXM_NIL = "http://codes.wmo.int/iwxxm/nil"
_NIL_MISSING = "http://codes.wmo.int/common/nil/missing"


def vona_level(metres: object, flight_level: object) -> tuple[str, str, str] | None:
    """
    Return the unit, value and reference of a height.

    Parameters
    ----------
    metres : object
        Height above mean sea level, or ``None``.
    flight_level : object
        Flight level, or ``None``.

    Returns
    -------
    tuple[str, str, str] | None
        ``None`` when there is no height.

    Examples
    --------
    >>> vona_level(1536.192, None), vona_level(None, 250), vona_level(None, None)
    (('M', '1536', 'MSL'), ('FL', '250', 'STD'), None)
    """
    if flight_level is not None:
        return "FL", f"{int(str(flight_level)):03d}", "STD"
    return None if metres is None else ("M", str(round(float(str(metres)))), "MSL")


def _bound_xml(side: str, level: tuple[str, str, str] | None) -> str:
    """
    Write the upper or lower limit of the bounding volume.

    Parameters
    ----------
    side : str
        ``upper`` or ``lower``.
    level : tuple[str, str, str] | None
        Result of ``_level``.

    Returns
    -------
    str
        Elevation and reference, or a nil elevation.
    """
    if level is None:
        return f"""
            <iwxxm:{side}Elevation xsi:nil="true" nilReason="{_NIL_MISSING}"/>"""
    uom, value, reference = level
    return f"""
            <iwxxm:{side}Elevation uom="{uom}">{value}</iwxxm:{side}Elevation>
            <iwxxm:{side}VerticalReference>{reference}</iwxxm:{side}VerticalReference>"""


def vona_volume_xml(pos_txt: str, *, upper: tuple[str, str, str] | None, lower: tuple[str, str, str] | None) -> str:
    """
    Write the bounding volume of the notice.

    Parameters
    ----------
    pos_txt : str
        Latitude and longitude, empty when the notice gives no position.
    upper : tuple[str, str, str] | None
        Upper limit from ``vona_level``.
    lower : tuple[str, str, str] | None
        Lower limit from ``vona_level``.

    Returns
    -------
    str
        XML with a leading line break, or ``""`` with no position.

    Examples
    --------
    >>> vona_volume_xml("", upper=None, lower=None)
    ''
    """
    if not pos_txt:
        return ""
    corner = 'srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326"'
    return f"""
    <iwxxm:boundingVolume>
        <iwxxm:ElevatedEnvelope>
            <gml:lowerCorner {corner}>{pos_txt}</gml:lowerCorner>
            <gml:upperCorner {corner}>{pos_txt}</gml:upperCorner>{_bound_xml("upper", upper)}{_bound_xml("lower", lower)}
        </iwxxm:ElevatedEnvelope>
    </iwxxm:boundingVolume>"""


def vona_point_xml(pos_txt: str, vol_slug: str) -> str:
    """
    Write the position of the volcano.

    Parameters
    ----------
    pos_txt : str
        Latitude and longitude, empty when the notice gives no position.
    vol_slug : str
        Id part for the volcano.

    Returns
    -------
    str
        Geometry XML, nil with no position.

    Examples
    --------
    >>> vona_point_xml("", "etna")
    '<iwxxm:phenomenonGeometry nilReason="http://codes.wmo.int/common/nil/missing"/>'
    """
    if not pos_txt:
        return f'<iwxxm:phenomenonGeometry nilReason="{_NIL_MISSING}"/>'
    return f"""<iwxxm:phenomenonGeometry>
                <gml:Point gml:id="vona.pt.{vol_slug}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/ers/EPSG/0/4326">
                    <gml:pos>{pos_txt}</gml:pos>
                </gml:Point>
            </iwxxm:phenomenonGeometry>"""


# XSD ``VolcanicAshCloudMovementType`` (vona.xsd) - do not invent tokens.
_VONA_ASH_MOVEMENT = frozenset(
    {
        "UNKNOWN",
        "OBSCURED",
        "VERTICAL",
        "N",
        "NE",
        "E",
        "SE",
        "S",
        "SW",
        "W",
        "NW",
    }
)


def _vona_ash_movement_token(raw: str | None) -> str | None:
    """
    Internal helper ``_vona_ash_movement_token``.

    Parameters
    ----------
    raw : str | None
        Argument ``raw``.

    Returns
    -------
    str | None
        Return value.
    """
    token = re.sub(r"\s+", " ", (raw or "").strip().upper())
    if not token:
        return None
    if token not in _VONA_ASH_MOVEMENT:
        raise ValueError(f"unknown VONA MOV / ash movement token: {raw!r} (not in VolcanicAshCloudMovementType)")
    return token


def _vona_ash_phenomenon_property(
    ir: dict[str, Any],
    *,
    peer: bool,
    vol_slug: str,
) -> str:
    """
    Internal helper ``_vona_ash_phenomenon_property``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    peer : bool
        Argument ``peer``.

    vol_slug : str
        Argument ``vol_slug``.

    Returns
    -------
    str
        Return value.
    """
    height_source = ir.get("height_source")
    movement = _vona_ash_movement_token(cast(str | None, ir.get("movement")))
    use_extent = (not peer) and bool(height_source or movement)
    if not use_extent:
        return f'<iwxxm:phenomenonProperty nilReason="{_IWXXM_NIL}/inapplicable"></iwxxm:phenomenonProperty>'

    hs_xml = (
        f"\n                    <iwxxm:heightSource>{escape(str(height_source))}</iwxxm:heightSource>"
        if height_source
        else f'\n                    <iwxxm:heightSource xsi:nil="true" nilReason="{_IWXXM_NIL}/unknown"/>'
    )
    mov_xml = (
        f"\n                    <iwxxm:movement>{escape(movement)}</iwxxm:movement>"
        if movement
        else '\n                    <iwxxm:movement xsi:nil="true"/>'
    )
    return f"""<iwxxm:phenomenonProperty>
                <iwxxm:VolcanicAshCloudVerticalExtent gml:id="vona.ash.extent.{vol_slug}">{hs_xml}{mov_xml}
                </iwxxm:VolcanicAshCloudVerticalExtent>
            </iwxxm:phenomenonProperty>"""


def vona_ash_feature_xml(ir: dict[str, Any], *, peer: bool, vol_slug: str, ash_id: str, phen_time: str) -> str:
    """
    Write the ash cloud when the notice gives its height, height source or movement.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed notice.
    peer : bool
        Whether the notice is the official ``vona-A7-1`` example.
    vol_slug : str
        Id part for the volcano.
    ash_id : str
        ``gml:identifier`` of the cloud.
    phen_time : str
        ISO time of the observation.

    Returns
    -------
    str
        Feature XML with a leading line break, or ``""`` when there is no ash cloud.

    Examples
    --------
    >>> vona_ash_feature_xml({}, peer=False, vol_slug="etna", ash_id="a", phen_time="2026-02-16T01:30:00Z")
    ''
    """
    level = vona_level(ir.get("ash_cloud_height_m"), ir.get("ash_cloud_fl"))
    if level is None and not ir.get("height_source") and not ir.get("movement"):
        return ""
    geometry = f'<iwxxm:phenomenonGeometry nilReason="{_NIL_MISSING}"/>'
    if level is not None:
        geometry = f"""<iwxxm:phenomenonGeometry>
                <iwxxm:ElevatedLevel gml:id="vona.elev.ash.{vol_slug}" srsDimension="2" srsName="http://www.opengis.net/def/ers/EPSG/0/4326">
                    <iwxxm:elevation uom="{level[0]}">{level[1]}</iwxxm:elevation>
                    <iwxxm:verticalReference>{level[2]}</iwxxm:verticalReference>
                </iwxxm:ElevatedLevel>
            </iwxxm:phenomenonGeometry>"""
    return f"""
    <iwxxm:feature>
        <iwxxm:MeteorologicalFeature gml:id="vona.feat.ash.{vol_slug}">
            <gml:identifier codeSpace="http://vona/volcanic_ash_cloud">{escape(ash_id)}</gml:identifier>
            <iwxxm:phenomenonCategory>volcanicObservations</iwxxm:phenomenonCategory>
            <iwxxm:phenomenonTime>
                <gml:TimeInstant gml:id="vona.t.ash.{vol_slug}">
                    <gml:timePosition>{escape(phen_time)}</gml:timePosition>
                </gml:TimeInstant>
            </iwxxm:phenomenonTime>
            <iwxxm:phenomenon xlink:href="{_MET_FEATURE}/VOLCANIC_ASH"/>
            {geometry}
            {_vona_ash_phenomenon_property(ir, peer=peer, vol_slug=vol_slug)}
        </iwxxm:MeteorologicalFeature>
    </iwxxm:feature>"""
