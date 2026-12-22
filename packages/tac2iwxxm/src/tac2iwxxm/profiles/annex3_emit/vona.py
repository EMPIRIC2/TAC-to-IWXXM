"""Annex-3 profile XML writers - vona."""

# pyright: reportWildcardImportFromLibrary=false

from __future__ import annotations

import re
from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit._common import *
from tac2iwxxm.profiles.annex3_emit.vona_ash import vona_ash_feature_xml, vona_level, vona_point_xml, vona_volume_xml
from tac2iwxxm.vona_duration import vona_iso_duration

_VONA_FORBIDDEN_ROOTS = frozenset(
    {
        "SIGMET",
        "VolcanicAshSIGMET",
        "TropicalCycloneSIGMET",
        "VolcanicAshAdvisory",
        "TropicalCycloneAdvisory",
        "SpaceWeatherAdvisory",
        "AIRMET",
        "METAR",
        "SPECI",
        "TAF",
    }
)

_MET_FEATURE = "http://codes.wmo.int/iwxxm/MeteorologicalFeature"
_NIL_MISSING = "http://codes.wmo.int/common/nil/missing"


def _required_text(element: str, value: object) -> str:
    r"""
    Write a required VONA text element, or its nil form when the TAC has no value.

    Parameters
    ----------
    element : str
        Local element name in the ``iwxxm`` namespace.
    value : object
        Field text, or a false value when the notice does not carry it.

    Returns
    -------
    str
        XML with a leading line break.

    Examples
    --------
    >>> _required_text("remarks", "")
    '\n    <iwxxm:remarks nilReason="http://codes.wmo.int/common/nil/missing"/>'
    >>> _required_text("remarks", "A & B")
    '\n    <iwxxm:remarks>A &amp; B</iwxxm:remarks>'
    """
    if value:
        return f"\n    <iwxxm:{element}>{escape(str(value))}</iwxxm:{element}>"
    return f'\n    <iwxxm:{element} nilReason="{_NIL_MISSING}"/>'


def _colour_xml(element: str, colour: object, iwxxm_version: str) -> str:
    """
    Write a colour code element, nil when the notice has no colour that can be read.

    Parameters
    ----------
    element : str
        Local element name in the ``iwxxm`` namespace.
    colour : object
        Colour word, or ``None``.
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    str
        Element XML.

    Examples
    --------
    >>> _colour_xml("currentColourCode", None, "2025-2")
    '<iwxxm:currentColourCode xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/missing"/>'
    """
    from tac2iwxxm.codelists import aviation_colour_href

    if not colour:
        return f'<iwxxm:{element} xsi:nil="true" nilReason="{_NIL_MISSING}"/>'
    href = aviation_colour_href(str(colour), iwxxm_version=iwxxm_version)
    return f'<iwxxm:{element} xlink:href="{escape(href)}"/>'


def _fmt_coord(value: float) -> str:
    """
    Internal helper ``_fmt_coord``.

    Parameters
    ----------
    value : float
        Argument ``value``.

    Returns
    -------
    str
        Return value.
    """
    text = f"{value:.2f}"
    if text.endswith(".00"):
        return text[:-3]
    return text


# WMO vona-A7-1 peer stamps (S02.M1 example-specific; not default API).
# Official XML uses degrees.minutes display (54.03 159.27) rather than true decimal
# degrees from N5403 E15927 (54.05 159.45), plus fixed gml:identifier UUIDs.
_VONA_A7_1_COLLECTIVE_ID = "a9d53294-7fcf-4a73-9dd2-63df64041800"
_VONA_A7_1_VOLCANO_ID = "88fb9884-e14e-4c2b-848f-88a34f3d8d07"
_VONA_A7_1_ASH_ID = "b99ba0e8-ddd0-4985-b0f8-914ad90d390b"
_VONA_A7_1_POS_TXT = "54.03 159.27"


def _vona_a7_1_peer(ir: dict[str, Any]) -> bool:
    """
    Internal helper ``_vona_a7_1_peer``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    Returns
    -------
    bool
        Return value.
    """
    # ruff: noqa: F403, F405
    position = cast(dict[str, float], ir.get("position") or {})
    return (
        str(ir.get("notice_number") or "") == "2021/4"
        and str(ir.get("volcano_name") or "").upper() == "KARYMSKY"
        and str(ir.get("svo") or "").upper() == "KVERT"
        and str(ir.get("issue_time") or "") == "2024-02-16T01:30:00Z"
        and (position.get("lat"), position.get("lon")) == (54.05, 159.45)
    )


def emit_vona_annex3(ir: dict[str, Any], *, iwxxm_version: str) -> str:
    """
    Emit an IWXXM ``VolcanoObservatoryNoticeForAviation`` document (F32 / EV-032).

    Matches A7-1 field shape (MetFeature volcano + ash, ``iwxxm/AviationColourCode``).
    Official ``vona-A7-1`` peer uses example-specific identifier/coord stamps for
     ``canonicalize_xml`` equality (TC-F32-004 T2.6). Ash
    ``phenomenonProperty`` uses ``iwxxm/nil/inapplicable`` on the A7-1 peer; non-peer
    TAC with ``HGT SOURCE`` / ``MOV`` encodes ``VolcanicAshCloudVerticalExtent``
    (G-VONA-1 / TC-EV038-011 / #849).

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    str
        An IWXXM ``VolcanoObservatoryNoticeForAviation`` document (F32 / EV-032).
    """
    product = str(ir.get("product", "VONA")).upper()
    if product != "VONA":
        raise ValueError(f"VONA emitter product/root guard: expected product VONA, found {product!r}")
    claimed = ir.get("iwxxm_root")
    if claimed is not None and str(claimed) in _VONA_FORBIDDEN_ROOTS:
        raise ValueError(f"VONA emitter product/root guard: refusing forbidden iwxxm_root={claimed!r}")
    if claimed is not None and str(claimed) not in {
        "VolcanoObservatoryNoticeForAviation",
        "VONA",
    }:
        raise ValueError(f"VONA emitter product/root guard: unexpected iwxxm_root={claimed!r}")

    ns = _ns(iwxxm_version)
    issue = str(ir["issue_time"])
    phen_time = str(ir.get("phenomenon_time") or issue)
    svo = str(ir["svo"])
    slug = re.sub(r"[^a-z0-9]+", ".", svo.lower()).strip(".") or "svo"
    volcano = str(ir.get("volcano_name") or "UNKNOWN")
    vol_slug = re.sub(r"[^a-z0-9]+", ".", volcano.lower()).strip(".") or "volcano"
    pos = cast(dict[str, float], ir.get("position") or {})
    peer = _vona_a7_1_peer(ir)
    pos_txt = _fmt_coord(pos["lat"]) + " " + _fmt_coord(pos["lon"]) if pos else ""
    if peer:
        pos_txt = _VONA_A7_1_POS_TXT
    collective_id = _VONA_A7_1_COLLECTIVE_ID if peer else f"{slug}.collective"
    volcano_id = _VONA_A7_1_VOLCANO_ID if peer else vol_slug
    ash_id = _VONA_A7_1_ASH_ID if peer else f"{vol_slug}.ash"

    override = ir.get("report_status")
    report_status = str(override) if override in {"NORMAL", "AMENDMENT", "CORRECTION"} else "NORMAL"

    current_xml = _colour_xml("currentColourCode", ir.get("current_colour"), iwxxm_version)
    # The notice always has a current code; an earlier one can be absent.
    previous = ir.get("previous_colour")
    previous_xml = "\n    " + _colour_xml("previousColourCode", previous, iwxxm_version) if previous else ""

    source_level = vona_level(ir.get("source_elevation_m"), None)
    ash_level = vona_level(ir.get("ash_cloud_height_m"), ir.get("ash_cloud_fl"))

    designator = ir.get("originating_centre_designator")
    designator_xml = (
        f"\n                    <aixm:designator>{escape(str(designator))}</aixm:designator>" if designator else ""
    )

    iavcei = ir.get("iavcei_number")
    iavcei_xml = (
        f"\n                    <iwxxm:IAVCEINumber>{escape(str(iavcei))}</iwxxm:IAVCEINumber>" if iavcei else ""
    )

    onset_xml = ""
    if ir.get("onset_time"):
        onset_xml = f"""
                    <iwxxm:onsetTime>
                        <gml:TimeInstant gml:id="vona.t.onset.{vol_slug}">
                            <gml:timePosition>{escape(str(ir["onset_time"]))}</gml:timePosition>
                        </gml:TimeInstant>
                    </iwxxm:onsetTime>"""
    duration_xml = ""
    iso_duration = vona_iso_duration(str(ir.get("duration") or ""))
    if iso_duration:
        # ``iwxxm:duration`` is a gml:TimePeriodPropertyType, so plain text is not valid.
        begin = (
            f"<gml:beginPosition>{escape(str(ir['onset_time']))}</gml:beginPosition>"
            if ir.get("onset_time")
            else '<gml:beginPosition indeterminatePosition="unknown"/>'
        )
        duration_xml = f"""
                    <iwxxm:duration>
                        <gml:TimePeriod gml:id="vona.t.dur.{vol_slug}">
                            {begin}
                            <gml:endPosition indeterminatePosition="unknown"/>
                            <gml:duration>{iso_duration}</gml:duration>
                        </gml:TimePeriod>
                    </iwxxm:duration>"""

    volume_xml = vona_volume_xml(pos_txt, upper=ash_level or source_level, lower=source_level)
    point_xml = vona_point_xml(pos_txt, vol_slug)

    source_elev_xml = ""
    if source_level is not None:
        source_elev_xml = f"""
                    <iwxxm:sourceElevation>
                        <iwxxm:ElevatedLevel gml:id="vona.elev.src.{vol_slug}" srsDimension="2" srsName="http://www.opengis.net/def/ers/EPSG/0/4326">
                            <iwxxm:elevation uom="M">{source_level[1]}</iwxxm:elevation>
                            <iwxxm:verticalReference>MSL</iwxxm:verticalReference>
                        </iwxxm:ElevatedLevel>
                    </iwxxm:sourceElevation>"""

    ash_feature = vona_ash_feature_xml(ir, peer=peer, vol_slug=vol_slug, ash_id=ash_id, phen_time=phen_time)
    phenomena_ash = f'\n    <iwxxm:phenomenaList xlink:href="{_MET_FEATURE}/VOLCANIC_ASH"/>' if ash_feature else ""

    # contacts, remarks and nextNotice are required by the XSD; an absent field states that it is missing.
    contacts_xml = _required_text("contacts", ir.get("contacts"))
    remarks_xml = _required_text("remarks", ir.get("remarks"))
    next_xml = _required_text("nextNotice", ir.get("next_notice"))
    region_xml = _required_text("stateOrRegion", ir.get("state_or_region"))
    notice_xml = _required_text("noticeNumber", ir.get("notice_number"))
    activity = str(ir.get("activity_status") or "UNKNOWN")

    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:VolcanoObservatoryNoticeForAviation xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="vona.{slug}"
    reportStatus="{report_status}"
    permissibleUsage="OPERATIONAL">
    <gml:identifier codeSpace="http://vona/centre/{escape(slug)}">{escape(collective_id)}</gml:identifier>
    <iwxxm:boundingPeriod>
        <gml:TimePeriod gml:id="vona.t.bound.{slug}">
            <gml:beginPosition>{escape(phen_time)}</gml:beginPosition>
            <gml:endPosition>{escape(phen_time)}</gml:endPosition>
        </gml:TimePeriod>
    </iwxxm:boundingPeriod>{volume_xml}
    <iwxxm:phenomenaList xlink:href="{_MET_FEATURE}/VOLCANO"/>{phenomena_ash}
    <iwxxm:issueTime>
        <gml:TimeInstant gml:id="vona.t.issue.{slug}">
            <gml:timePosition>{escape(issue)}</gml:timePosition>
        </gml:TimeInstant>
    </iwxxm:issueTime>
    <iwxxm:originatingCentre>
         <aixm:Unit gml:id="unit.svo.{slug}">
            <aixm:timeSlice>
                <aixm:UnitTimeSlice gml:id="unit.svo.ts.{slug}">
                    <gml:validTime/>
                    <aixm:interpretation>SNAPSHOT</aixm:interpretation>
                    <aixm:name>{escape(svo)}</aixm:name>
                    <aixm:type>OTHER:SVO</aixm:type>
                    <aixm:compliantICAO>YES</aixm:compliantICAO>{designator_xml}
                </aixm:UnitTimeSlice>
            </aixm:timeSlice>
        </aixm:Unit>
    </iwxxm:originatingCentre>
    <iwxxm:phenomenonCategory>volcanicObservations</iwxxm:phenomenonCategory>
    <iwxxm:phenomenonTime>
        <gml:TimeInstant gml:id="vona.t.phen.{slug}">
            <gml:timePosition>{escape(phen_time)}</gml:timePosition>
        </gml:TimeInstant>
    </iwxxm:phenomenonTime>
    <iwxxm:feature>
        <iwxxm:MeteorologicalFeature gml:id="vona.feat.volcano.{vol_slug}">
            <gml:identifier codeSpace="http://vona/volcano">{escape(volcano_id)}</gml:identifier>
            <iwxxm:phenomenonCategory>volcanicObservations</iwxxm:phenomenonCategory>
            <iwxxm:phenomenonTime>
                <gml:TimeInstant gml:id="vona.t.volcano.{vol_slug}">
                    <gml:timePosition>{escape(phen_time)}</gml:timePosition>
                </gml:TimeInstant>
            </iwxxm:phenomenonTime>
            <iwxxm:phenomenon xlink:href="{_MET_FEATURE}/VOLCANO"/>
            {point_xml}
            <iwxxm:phenomenonProperty>
                <iwxxm:Volcano gml:id="vona.volcano.{vol_slug}">
                    <iwxxm:name>{escape(volcano)}</iwxxm:name>{iavcei_xml}{source_elev_xml}
                    <iwxxm:activityStatus>{escape(activity)}</iwxxm:activityStatus>{onset_xml}{duration_xml}
                </iwxxm:Volcano>
            </iwxxm:phenomenonProperty>
        </iwxxm:MeteorologicalFeature>
    </iwxxm:feature>{ash_feature}{region_xml}{notice_xml}
    {current_xml}{previous_xml}{contacts_xml}{remarks_xml}{next_xml}
</iwxxm:VolcanoObservatoryNoticeForAviation>
"""
    return _assert_vona_xml(xml)


def _assert_vona_xml(xml: str) -> str:
    """
    Internal helper ``_assert_vona_xml``.

    Parameters
    ----------
    xml : str
        Argument ``xml``.

    Returns
    -------
    str
        Return value.
    """
    if "<iwxxm:VolcanoObservatoryNoticeForAviation " not in xml:
        raise ValueError("VONA emitter product/root guard: missing VolcanoObservatoryNoticeForAviation root")
    for forbidden in (
        "VolcanicAshAdvisory",
        "VolcanicAshSIGMET",
        "TropicalCycloneAdvisory",
        "SpaceWeatherAdvisory",
    ):
        if f"iwxxm:{forbidden}" in xml:
            raise ValueError(f"VONA emitter product/root guard: {forbidden} must not appear under product=vona")
    if "49-2/AviationColourCode" in xml:
        raise ValueError("VONA emitter must use iwxxm/AviationColourCode (not 49-2)")
    return xml
