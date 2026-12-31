"""Annex-3 profile XML writers - vaa."""

# pyright: reportWildcardImportFromLibrary=false

from __future__ import annotations

import re
from typing import Any
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.xml_values import (
    namespace_of,
    next_advisory_xml,
    nil_attribute,
    phenomenon_time_xml,
)

_VAA_FORBIDDEN_ROOTS = frozenset(
    {
        "VolcanicAshSIGMET",
        "SIGMET",
        "TropicalCycloneSIGMET",
        "AIRMET",
        "TropicalCycloneAdvisory",
    }
)


def _vaa_deg_text(degrees: int | float) -> str:
    """
    Format an ash-cloud bearing, keeping half-degree compass points.

    Parameters
    ----------
    degrees : int | float
        Bearing from true north.

    Returns
    -------
    str
        Whole degrees as an integer, otherwise one decimal place.
    """
    number = float(degrees)
    if number.is_integer():
        return str(int(number))
    return f"{number:.1f}"


def _vaa_text_xml(element: str, ir: dict[str, Any], slot: str) -> str:
    """
    Write a free-text element, nil when the TAC says it has no value.

    Parameters
    ----------
    element : str
        IWXXM element name.

    ir : dict[str, Any]
        Parsed advisory.

    slot : str
        IR key of the text. ``<slot>_nil_reason`` holds the nil reason.

    Returns
    -------
    str
        The element.
    """
    if ir.get(f"{slot}_nil_reason"):
        return f"\n    <iwxxm:{element}{nil_attribute(str(ir[f'{slot}_nil_reason']))}/>"
    return f"\n    <iwxxm:{element}>{escape(str(ir.get(slot, '')))}</iwxxm:{element}>"


def _vaa_wind_xml(wind: dict[str, Any], *, gid: str) -> str:
    """
    Write the wind of one layer, given when ash is not identifiable.

    Parameters
    ----------
    wind : dict[str, Any]
        Layer wind from ``parse_vaa``.

    gid : str
        ``gml:id`` prefix.

    Returns
    -------
    str
        The ``iwxxm:wind`` element, as in the WMO example ``FVAG01SABM-1600``.
    """
    if wind["lower_fl"] is None:
        lower = "<aixm:lowerLimit>GND</aixm:lowerLimit>"
        lower_ref = "SFC"
    else:
        lower = f'<aixm:lowerLimit uom="FL">{wind["lower_fl"]}</aixm:lowerLimit>'
        lower_ref = "STD"
    direction = ""
    if wind["direction_deg"] is not None:
        direction = f"""
                    <iwxxm:windDirection uom="deg">{wind["direction_deg"]}</iwxxm:windDirection>"""
    return f"""
            <iwxxm:wind>
                <iwxxm:WindObservedOrEstimated gml:id="{gid}" variableWindDirection="{"false" if direction else "true"}">
                    <iwxxm:verticalLayer>
                        <aixm:AirspaceLayer gml:id="{gid}.layer">
                            <aixm:upperLimit uom="FL">{wind["upper_fl"]}</aixm:upperLimit>
                            <aixm:upperLimitReference>STD</aixm:upperLimitReference>
                            {lower}
                            <aixm:lowerLimitReference>{lower_ref}</aixm:lowerLimitReference>
                        </aixm:AirspaceLayer>
                    </iwxxm:verticalLayer>{direction}
                    <iwxxm:windSpeed uom="{wind["speed_uom"]}">{wind["speed"]}</iwxxm:windSpeed>
                </iwxxm:WindObservedOrEstimated>
            </iwxxm:wind>"""


def _vaa_cloud_extent_xml(cloud: dict[str, Any], *, gid: str) -> str:
    """
    Internal helper ``_vaa_cloud_extent_xml``.

    Parameters
    ----------
    cloud : dict[str, Any]
        Argument ``cloud``.

    gid : str
        Argument ``gid``.

    Returns
    -------
    str
        Return value.
    """
    if cloud.get("lower") == "GND":
        limits = f"""
                            <aixm:upperLimit uom="FL">{int(cloud["upper_fl"])}</aixm:upperLimit>
                            <aixm:upperLimitReference>STD</aixm:upperLimitReference>
                            <aixm:lowerLimit>GND</aixm:lowerLimit>
                            <aixm:lowerLimitReference>SFC</aixm:lowerLimitReference>"""
    else:
        limits = f"""
                            <aixm:upperLimit uom="FL">{int(cloud["upper_fl"])}</aixm:upperLimit>
                            <aixm:upperLimitReference>STD</aixm:upperLimitReference>
                            <aixm:lowerLimit uom="FL">{int(cloud["lower_fl"])}</aixm:lowerLimit>
                            <aixm:lowerLimitReference>STD</aixm:lowerLimitReference>"""
    pos_list = escape(str(cloud["pos_list"]))
    motion = ""
    if "motion_dir_deg" in cloud and "motion_speed_kmh" in cloud:
        motion = f"""
                    <iwxxm:directionOfMotion uom="deg">{_vaa_deg_text(cloud["motion_dir_deg"])}</iwxxm:directionOfMotion>
                    <iwxxm:speedOfMotion uom="km/h">{int(cloud["motion_speed_kmh"])}</iwxxm:speedOfMotion>"""
    elif "motion_dir_deg" in cloud and "motion_speed_kt" in cloud:
        motion = f"""
                    <iwxxm:directionOfMotion uom="deg">{_vaa_deg_text(cloud["motion_dir_deg"])}</iwxxm:directionOfMotion>
                    <iwxxm:speedOfMotion uom="[kn_i]">{int(cloud["motion_speed_kt"])}</iwxxm:speedOfMotion>"""
    return f"""
                    <iwxxm:ashCloudExtent>
                        <aixm:AirspaceVolume gml:id="{gid}.vol">{limits}
                            <aixm:horizontalProjection>
                                <aixm:Surface gml:id="{gid}.sfc" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                                    <gml:patches>
                                        <gml:PolygonPatch>
                                            <gml:exterior>
                                                <gml:LinearRing>
                                                    <gml:posList>{pos_list}</gml:posList>
                                                </gml:LinearRing>
                                            </gml:exterior>
                                        </gml:PolygonPatch>
                                    </gml:patches>
                                </aixm:Surface>
                            </aixm:horizontalProjection>
                        </aixm:AirspaceVolume>
                    </iwxxm:ashCloudExtent>{motion}"""


def emit_vaa_annex3(ir: dict[str, Any], *, iwxxm_version: str) -> str:
    """
    Emit an IWXXM ``VolcanicAshAdvisory`` document (F6.f / F26 themes V2-V3).

    Product/root guard (TC-F26-006 / #736): under ``product=vaa`` this emitter
    always opens ``iwxxm:VolcanicAshAdvisory`` and never ``VolcanicAshSIGMET``
    (or other SIGMET-family / TCA roots). Rejects IR that claims a forbidden
    ``iwxxm_root`` or non-VAA ``product``.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    str
        An IWXXM ``VolcanicAshAdvisory`` document (F6.f / F26 themes V2-V3).
    """
    product = str(ir.get("product", "VAA")).upper()
    if product != "VAA":
        raise ValueError(f"VAA emitter product/root guard: expected product VAA, found {product!r}")
    claimed = ir.get("iwxxm_root")
    if claimed is not None and str(claimed) in _VAA_FORBIDDEN_ROOTS:
        raise ValueError(
            f"VAA emitter product/root guard: refusing forbidden iwxxm_root={claimed!r} "
            "(never emit VolcanicAshSIGMET under product=vaa)"
        )
    if claimed is not None and str(claimed) not in {"VolcanicAshAdvisory", "VAA"}:
        raise ValueError(f"VAA emitter product/root guard: unexpected iwxxm_root={claimed!r}")

    ns = namespace_of(iwxxm_version)
    vaac = str(ir["vaac"])
    volcano = str(ir["volcano"])
    issue = str(ir["issue_time"])
    override = ir.get("report_status")
    if override in {"NORMAL", "AMENDMENT", "CORRECTION"}:  # noqa: SIM108 — keep branches for per-file coverage
        report_status = str(override)
    else:
        report_status = "NORMAL"
    slug = re.sub(r"[^a-z0-9]+", ".", volcano.lower()).strip(".")
    lat = ir.get("lat")
    lon = ir.get("lon")
    pos = ""
    if lat is not None and lon is not None:
        pos = f"""
            <metce:position>
                <gml:Point gml:id="volcano.pos.{slug}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
                    <gml:pos>{lat} {lon}</gml:pos>
                </gml:Point>
            </metce:position>"""
    elif ir.get("position_nil_reason"):
        pos = f"\n            <metce:position{nil_attribute(str(ir['position_nil_reason']))}/>"
    # metce:EruptingVolcano requires eruptionDate; with no date the volcano is a plain metce:Volcano.
    volcano_el = "EruptingVolcano" if ir.get("eruption_date") else "Volcano"
    eruption_date_xml = ""
    if ir.get("eruption_date"):
        eruption_date_xml = f"\n            <metce:eruptionDate>{escape(str(ir['eruption_date']))}</metce:eruptionDate>"
    elev = ""
    # IWXXM 2025-2 renamed summitElevation to sourceElevationAMSL and the observed status
    # IDENTIFIABLE to PROVIDED.
    current = iwxxm_version == "2025-2"
    elev_tag = "sourceElevationAMSL" if current else "summitElevation"
    if ir.get("source_elevation_m") is not None:
        elev = f'\n    <iwxxm:{elev_tag} uom="m">{ir["source_elevation_m"]}</iwxxm:{elev_tag}>'
    elif ir.get("source_elevation_ft") is not None:
        elev = f'\n    <iwxxm:{elev_tag} uom="[ft_i]">{ir["source_elevation_ft"]}</iwxxm:{elev_tag}>'
    elif ir.get("source_elevation_nil_reason"):
        elev = (
            f'\n    <iwxxm:{elev_tag} uom="N/A"{nil_attribute(str(ir["source_elevation_nil_reason"]), nillable=True)}/>'
        )
    area = _vaa_text_xml("stateOrRegion", ir, "area") if ir.get("area") else ""

    obs_clouds: list[dict[str, Any]] = list(ir.get("observation_clouds") or [])
    obs_status = str(ir.get("observation_status") or ("PROVIDED" if obs_clouds else ""))
    if not current:
        # Before 2025-2 the only statuses are IDENTIFIABLE and NOT_IDENTIFIABLE.
        obs_status = {"PROVIDED": "IDENTIFIABLE", "NOT_IDENTIFIABLE": "NOT_IDENTIFIABLE"}.get(obs_status, "")
    if obs_status:
        estimated = ' isEstimated="true"' if ir.get("observation_estimated") else ""
        wind_xml = "".join(
            _vaa_wind_xml(wind, gid=f"obs.wind.{idx}") for idx, wind in enumerate(ir.get("observation_winds") or [])
        )
        ash_xml: list[str] = []
        for idx, cloud in enumerate(obs_clouds):
            extent = _vaa_cloud_extent_xml(cloud, gid=f"obs.cloud.{idx}")
            ash_xml.append(
                f"""
            <iwxxm:ashCloud>
                <iwxxm:VolcanicAshCloudObservedOrEstimated gml:id="obs.cloud.{idx}">{extent}
                </iwxxm:VolcanicAshCloudObservedOrEstimated>
            </iwxxm:ashCloud>"""
            )
        observation = f"""
    <iwxxm:observation>
        <iwxxm:VolcanicAshObservedOrEstimatedConditions gml:id="obs.{slug}" status="{obs_status}"{estimated}>{phenomenon_time_xml(ir.get("observation_time"), gid="t.obs")}{wind_xml}{"".join(ash_xml)}
        </iwxxm:VolcanicAshObservedOrEstimatedConditions>
    </iwxxm:observation>"""
    else:
        observation = '\n    <iwxxm:observation nilReason="http://codes.wmo.int/common/nil/missing"/>'

    forecast_blocks: list[str] = []
    for idx, fcst in enumerate(list(ir.get("forecasts") or [])):
        status = str(fcst.get("status", "PROVIDED"))
        clouds: list[dict[str, Any]] = list(fcst.get("clouds") or [])
        ash_xml_fcst: list[str] = []
        for cidx, cloud in enumerate(clouds):
            extent = _vaa_cloud_extent_xml(cloud, gid=f"fcst.{idx}.cloud.{cidx}")
            # Forecast clouds have no motion in WMO A7-2.
            extent = re.sub(
                r"\n\s*<iwxxm:directionOfMotion.*?</iwxxm:speedOfMotion>",
                "",
                extent,
                flags=re.DOTALL,
            )
            ash_xml_fcst.append(
                f"""
            <iwxxm:ashCloud>
                <iwxxm:VolcanicAshCloudForecast gml:id="fcst.{idx}.cloud.{cidx}">{extent}
                </iwxxm:VolcanicAshCloudForecast>
            </iwxxm:ashCloud>"""
            )
        forecast_blocks.append(
            f"""
    <iwxxm:forecast>
        <iwxxm:VolcanicAshForecastConditions gml:id="fcst.{idx}" status="{escape(status)}">{phenomenon_time_xml(fcst.get("time"), gid=f"t.fcst.{idx}")}{"".join(ash_xml_fcst)}
        </iwxxm:VolcanicAshForecastConditions>
    </iwxxm:forecast>"""
        )

    remarks_xml = ""
    if ir.get("remarks") and not ir.get("remarks_nil"):
        remarks_xml = f"\n    <iwxxm:remarks>{escape(str(ir['remarks']))}</iwxxm:remarks>"
    elif ir.get("remarks_nil"):
        remarks_xml = '\n    <iwxxm:remarks nilReason="http://codes.wmo.int/common/nil/inapplicable"/>'

    next_xml = next_advisory_xml(ir)

    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:VolcanicAshAdvisory xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:metce="http://def.wmo.int/metce/2013"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="vaa.{slug}"
    reportStatus="{report_status}"
    permissibleUsage="OPERATIONAL">
    <iwxxm:issueTime>
        <gml:TimeInstant gml:id="t.issue">
            <gml:timePosition>{issue}</gml:timePosition>
        </gml:TimeInstant>
    </iwxxm:issueTime>
    <iwxxm:issuingVolcanicAshAdvisoryCentre>
        <aixm:Unit gml:id="unit.vaac.{vaac.lower()}">
            <aixm:timeSlice>
                <aixm:UnitTimeSlice gml:id="unit.vaac.ts.{vaac.lower()}">
                    <gml:validTime/>
                    <aixm:interpretation>SNAPSHOT</aixm:interpretation>
                    <aixm:name>{escape(vaac)}</aixm:name>
                    <aixm:type>OTHER:VAAC</aixm:type>
                </aixm:UnitTimeSlice>
            </aixm:timeSlice>
        </aixm:Unit>
    </iwxxm:issuingVolcanicAshAdvisoryCentre>
    <iwxxm:volcano>
        <metce:{volcano_el} gml:id="volcano.{slug}">
            <metce:name>{escape(volcano)}</metce:name>{pos}{eruption_date_xml}
        </metce:{volcano_el}>
    </iwxxm:volcano>{area}{elev}{_vaa_text_xml("advisoryNumber", ir, "advisory_number")}{_vaa_text_xml("informationSource", ir, "information_source")}{_vaa_text_xml("eruptionDetails", ir, "eruption_details")}{observation}{"".join(forecast_blocks)}{remarks_xml}{next_xml}
</iwxxm:VolcanicAshAdvisory>
"""
    return _assert_vaa_advisory_xml(xml)


def _assert_vaa_advisory_xml(xml: str) -> str:
    """
    Internal helper ``_assert_vaa_advisory_xml``.

    Parameters
    ----------
    xml : str
        Argument ``xml``.

    Returns
    -------
    str
        Return value.
    """
    if "<iwxxm:VolcanicAshAdvisory " not in xml:
        raise ValueError("VAA emitter product/root guard: missing VolcanicAshAdvisory root")
    if "<iwxxm:VolcanicAshSIGMET " in xml or "iwxxm:VolcanicAshSIGMET" in xml:
        raise ValueError("VAA emitter product/root guard: VolcanicAshSIGMET must not appear under product=vaa")
    return xml
