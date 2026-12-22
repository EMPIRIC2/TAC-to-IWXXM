"""Annex-3 profile XML writers - swxa."""

# pyright: reportWildcardImportFromLibrary=false
# ruff: noqa: F403, F405

from __future__ import annotations

import re
from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit._common import *
from tac2iwxxm.profiles.annex3_emit.swxa_region import swxa_region_xml

_NIL = "http://codes.wmo.int/common/nil"
_SWXA_FORBIDDEN_ROOTS = frozenset(
    {
        "SIGMET",
        "VolcanicAshSIGMET",
        "TropicalCycloneSIGMET",
        "VolcanicAshAdvisory",
        "TropicalCycloneAdvisory",
        "AIRMET",
    }
)


def _swxa_analysis_xml(
    block: dict[str, Any],
    *,
    time_indicator: str,
    slug: str,
    idx: int,
    iwxxm_version: str = "2025-2",
) -> str:
    """
    Write one ``iwxxm:analysis`` (observation or forecast).

    Parameters
    ----------
    block : dict[str, Any]
        Parsed analysis: ``time``, ``no_swx_exp`` and ``groups``.
    time_indicator : str
        ``OBSERVATION`` or ``FORECAST``.
    slug : str
        Id part for the advisory centre.
    idx : int
        Analysis number in the advisory.
    iwxxm_version : str, optional
        IWXXM release line. IWXXM 2025-2 groups regions under
        ``intensityAndRegion``; earlier releases put ``region`` in the analysis.

    Returns
    -------
    str
        Analysis XML. With no region it has a nil element with the reason.
    """
    aid = f"swxa.an.{slug}.{idx}"
    grouped = iwxxm_version == "2025-2"
    # gml:id must be unique in the document: later analyses add their index.
    region_slug = slug if idx == 0 else f"{slug}.a{idx}"
    parts: list[str] = []
    loc_i = 0
    written: list[dict[str, Any]] = []
    for g_idx, group in enumerate([] if block.get("no_swx_exp") else list(block.get("groups") or [])):
        area = {key: value for key, value in group.items() if key != "intensity"}
        if not grouped and area in written:
            # The intensity is in the phenomenon code, so the same region is written once.
            continue
        written.append(area)
        regions: list[tuple[str, list[tuple[float, float]] | None]] = [
            (str(loc), None) for loc in list(group.get("locations") or [])
        ]
        if group.get("polygon"):
            regions.append(("", [(float(lat), float(lon)) for lat, lon in group["polygon"]]))
        regions_xml = ""
        for loc, polygon in regions:
            regions_xml += swxa_region_xml(
                loc,
                slug=region_slug,
                idx=loc_i,
                iwxxm_version=iwxxm_version,
                lower_fl=group.get("lower_fl"),
                polygon=polygon,
                upper_fl=group.get("upper_fl"),
                longitudes=group.get("longitudes"),
            )
            loc_i += 1
        if not regions_xml:
            continue
        if not grouped:
            parts.append(regions_xml)
            continue
        intensity = str(group.get("intensity", "MOD"))
        parts.append(
            f"""
            <iwxxm:intensityAndRegion>
                <iwxxm:SpaceWeatherIntensityAndRegion gml:id="{aid}.iar.{g_idx}">
                    <iwxxm:intensity>{escape(intensity)}</iwxxm:intensity>{regions_xml}
                </iwxxm:SpaceWeatherIntensityAndRegion>
            </iwxxm:intensityAndRegion>"""
        )
    if not parts:
        reason = "nothingOfOperationalSignificance" if block.get("no_swx_exp") else "missing"
        tag = "intensityAndRegion" if grouped else "region"
        parts.append(f'\n            <iwxxm:{tag} nilReason="{_NIL}/{reason}"/>')
    time_xml = f'<iwxxm:phenomenonTime nilReason="{_NIL}/missing"/>'
    if block.get("time"):
        time_xml = f"""<iwxxm:phenomenonTime>
                <gml:TimeInstant gml:id="{aid}.t">
                    <gml:timePosition>{escape(str(block["time"]))}</gml:timePosition>
                </gml:TimeInstant>
            </iwxxm:phenomenonTime>"""
    return f"""
    <iwxxm:analysis>
        <iwxxm:SpaceWeatherAnalysis gml:id="{aid}" timeIndicator="{time_indicator}">
            {time_xml}{"".join(parts)}
        </iwxxm:SpaceWeatherAnalysis>
    </iwxxm:analysis>"""


def _swxa_effects(ir: dict[str, Any]) -> list[str]:
    """
    Return the effect codes of the advisory.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed advisory.

    Returns
    -------
    list[str]
        ``effects``, or the one ``effect``.

    Examples
    --------
    >>> _swxa_effects({"effect": "GNSS"}), _swxa_effects({})
    (['GNSS'], [])
    """
    effects = ir.get("effects") or [ir.get("effect")]
    return [str(effect) for effect in cast(list[object], effects) if effect]


def _swxa_phenomena(ir: dict[str, Any]) -> list[str]:
    """
    Return SpaceWxPhenomena codes for releases before IWXXM 2025-2.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed advisory.

    Returns
    -------
    list[str]
        Codes from the effect line (``HF COM MOD`` gives ``HF_COM_MOD``). When
        the effect line has no intensity, the effect is joined to each
        intensity in the analyses.

    Examples
    --------
    >>> _swxa_phenomena({"phenomena": ["GNSS_MOD"]})
    ['GNSS_MOD']
    >>> _swxa_phenomena({"effect": "HF_COM", "observation": {"groups": [{"intensity": "SEV"}, {"intensity": "MOD"}]}})
    ['HF_COM_SEV', 'HF_COM_MOD']
    """
    given = [str(code) for code in list(ir.get("phenomena") or [])]
    effects = [effect for effect in _swxa_effects(ir) if f"{effect}_MOD" not in given and f"{effect}_SEV" not in given]
    blocks: list[object] = [ir.get("observation"), *cast(list[object], list(ir.get("forecasts") or []))]
    intensities: list[str] = []
    for block in blocks:
        if not isinstance(block, dict):
            continue
        for group in cast(list[dict[str, Any]], cast(dict[str, Any], block).get("groups") or []):
            intensity = str(group.get("intensity", "MOD"))
            if intensity not in intensities:
                intensities.append(intensity)
    return [*given, *(f"{effect}_{intensity}" for effect in effects for intensity in intensities)]


def emit_swxa_annex3(ir: dict[str, Any], *, iwxxm_version: str) -> str:
    """
    Emit an IWXXM ``SpaceWeatherAdvisory`` document (F28 / EV-029 M11).

    Product/root guard: under ``product=swxa`` always opens
    ``iwxxm:SpaceWeatherAdvisory`` and never SIGMET/VAA/TCA roots.
    Geometry for SpaceWxLocation bands is approximate (S02.L1 may use
    ``wmoReference`` vs vendor golden equality).

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    str
        An IWXXM ``SpaceWeatherAdvisory`` document (F28 / EV-029 M11).
    """
    product = str(ir.get("product", "SWXA")).upper()
    if product != "SWXA":
        raise ValueError(f"SWXA emitter product/root guard: expected product SWXA, found {product!r}")
    claimed = ir.get("iwxxm_root")
    if claimed is not None and str(claimed) in _SWXA_FORBIDDEN_ROOTS:
        raise ValueError(f"SWXA emitter product/root guard: refusing forbidden iwxxm_root={claimed!r}")
    if claimed is not None and str(claimed) not in {"SpaceWeatherAdvisory", "SWXA"}:
        raise ValueError(f"SWXA emitter product/root guard: unexpected iwxxm_root={claimed!r}")

    ns = _ns(iwxxm_version)
    swxc = str(ir["swxc"])
    issue = str(ir["issue_time"])
    slug = re.sub(r"[^a-z0-9]+", ".", swxc.lower()).strip(".") or "swxc"
    advisory_number = str(ir.get("advisory_number") or "")
    number_xml = f'<iwxxm:advisoryNumber nilReason="{_NIL}/missing"/>'
    if advisory_number:
        number_xml = f"<iwxxm:advisoryNumber>{escape(advisory_number)}</iwxxm:advisoryNumber>"

    override = ir.get("report_status")
    report_status = str(override) if override in {"NORMAL", "AMENDMENT", "CORRECTION"} else "NORMAL"

    replaced_xml = ""
    for num in list(ir.get("replaced_advisory_numbers") or []):
        replaced_xml += f"\n    <iwxxm:replacedAdvisoryNumber>{escape(str(num))}</iwxxm:replacedAdvisoryNumber>"

    effect_xml = "".join(f"\n    <iwxxm:effect>{escape(effect)}</iwxxm:effect>" for effect in _swxa_effects(ir))
    if iwxxm_version != "2025-2":
        # Releases before 2025-2 have no ``effect`` element: one phenomenon code for each effect and intensity.
        effect_xml = "".join(
            f'\n    <iwxxm:phenomenon xlink:href="http://codes.wmo.int/49-2/SpaceWxPhenomena/{escape(code)}"/>'
            for code in _swxa_phenomena(ir)
        )

    analyses: list[str] = []
    obs = ir.get("observation")
    if isinstance(obs, dict):
        analyses.append(
            _swxa_analysis_xml(
                cast(dict[str, Any], obs),
                time_indicator="OBSERVATION",
                slug=slug,
                idx=0,
                iwxxm_version=iwxxm_version,
            )
        )
    for f_idx, fcst in enumerate(list(ir.get("forecasts") or []), start=1):
        if isinstance(fcst, dict):
            analyses.append(
                _swxa_analysis_xml(
                    cast(dict[str, Any], fcst),
                    time_indicator="FORECAST",
                    slug=slug,
                    idx=f_idx,
                    iwxxm_version=iwxxm_version,
                )
            )

    if not analyses:
        analyses.append(f'\n    <iwxxm:analysis nilReason="{_NIL}/missing"/>')

    if ir.get("remarks") and not ir.get("remarks_nil"):
        remarks_xml = f"\n    <iwxxm:remarks>{escape(str(ir['remarks']))}</iwxxm:remarks>"
    elif ir.get("remarks_nil"):
        remarks_xml = '\n    <iwxxm:remarks nilReason="http://codes.wmo.int/common/nil/inapplicable"/>'
    else:
        remarks_xml = f'\n    <iwxxm:remarks nilReason="{_NIL}/missing"/>'

    if ir.get("next_advisory_nil"):
        next_xml = '\n    <iwxxm:nextAdvisoryTime nilReason="http://codes.wmo.int/common/nil/inapplicable"/>'
    elif ir.get("next_advisory_time"):
        next_xml = f"""
    <iwxxm:nextAdvisoryTime>
        <gml:TimeInstant gml:id="swxa.t.next.{slug}">
            <gml:timePosition>{escape(str(ir["next_advisory_time"]))}</gml:timePosition>
        </gml:TimeInstant>
    </iwxxm:nextAdvisoryTime>"""
    else:
        next_xml = f'\n    <iwxxm:nextAdvisoryTime nilReason="{_NIL}/missing"/>'

    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:SpaceWeatherAdvisory xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="swxa.{slug}"
    reportStatus="{report_status}"
    permissibleUsage="OPERATIONAL">
    <iwxxm:issueTime>
        <gml:TimeInstant gml:id="swxa.t.issue.{slug}">
            <gml:timePosition>{escape(issue)}</gml:timePosition>
        </gml:TimeInstant>
    </iwxxm:issueTime>
    <iwxxm:issuingSpaceWeatherCentre>
        <aixm:Unit gml:id="unit.swxc.{slug}">
            <aixm:timeSlice>
                <aixm:UnitTimeSlice gml:id="unit.swxc.ts.{slug}">
                    <gml:validTime/>
                    <aixm:interpretation>SNAPSHOT</aixm:interpretation>
                    <aixm:name>{escape(swxc)}</aixm:name>
                    <aixm:type>OTHER:SWXC</aixm:type>
                </aixm:UnitTimeSlice>
            </aixm:timeSlice>
        </aixm:Unit>
    </iwxxm:issuingSpaceWeatherCentre>
    {number_xml}{replaced_xml}{effect_xml}{"".join(analyses)}{remarks_xml}{next_xml}
</iwxxm:SpaceWeatherAdvisory>
"""
    return _assert_swxa_advisory_xml(xml)


def _assert_swxa_advisory_xml(xml: str) -> str:
    """
    Internal helper ``_assert_swxa_advisory_xml``.

    Parameters
    ----------
    xml : str
        Argument ``xml``.

    Returns
    -------
    str
        Return value.
    """
    if "<iwxxm:SpaceWeatherAdvisory " not in xml:
        raise ValueError("SWXA emitter product/root guard: missing SpaceWeatherAdvisory root")
    for forbidden in (
        "TropicalCycloneSIGMET",
        "VolcanicAshSIGMET",
        "VolcanicAshAdvisory",
        "TropicalCycloneAdvisory",
    ):
        if f"iwxxm:{forbidden}" in xml:
            raise ValueError(f"SWXA emitter product/root guard: {forbidden} must not appear under product=swxa")
    return xml
