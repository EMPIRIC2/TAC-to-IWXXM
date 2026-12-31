"""Write an ICAO SIGMET."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.sigmet.analysis import (
    sigmet_forecast_position_xml,
    sigmet_location_analysis_xml,
    sigmet_moved_to_fir_xml,
)
from tac2iwxxm.profiles.annex3_emit.sigmet.convective_sigmet import emit_convective_sigmet_annex3
from tac2iwxxm.profiles.annex3_emit.sigmet.geometry import sigmet_geometry_xml
from tac2iwxxm.profiles.annex3_emit.sigmet.hazard_times import hazard_times, time_near_validity_start
from tac2iwxxm.profiles.annex3_emit.sigmet.header import sequence_number, sigmet_header_units, sigmet_root_name
from tac2iwxxm.profiles.annex3_emit.sigmet.motion import sigmet_motion_xml
from tac2iwxxm.profiles.annex3_emit.sigmet.tropical_cyclone import (
    sigmet_tc_forecast_xml,
    sigmet_tc_position_xml,
    sigmet_tropical_cyclone_xml,
)
from tac2iwxxm.profiles.annex3_emit.sigmet.volcano import sigmet_volcano_xml
from tac2iwxxm.profiles.annex3_emit.sigmet.wmo_examples import (
    is_wmo_sigmet_multi_location_va_yudd,
    is_wmo_sigmet_va_eggx,
)
from tac2iwxxm.profiles.annex3_emit.xml_values import namespace_of, sigmet_phenomenon_href


def emit_sigmet_annex3(ir: dict[str, Any], *, iwxxm_version: str) -> str:
    """
    Emit an IWXXM SIGMET / VolcanicAshSIGMET / TropicalCycloneSIGMET document.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    str
        An IWXXM SIGMET / VolcanicAshSIGMET / TropicalCycloneSIGMET document.
    """
    if ir.get("convective"):
        return emit_convective_sigmet_annex3(ir, iwxxm_version=iwxxm_version)
    ns = namespace_of(iwxxm_version)
    fir = str(ir["fir"])
    issue, begin, end = hazard_times(ir)
    cancel = bool(ir.get("cancel"))
    root = sigmet_root_name(ir)
    if cancel:
        gml_id = f"sigmet.cnl.{fir.lower()}"
    elif root == "VolcanicAshSIGMET":
        gml_id = f"sigmet.va.{fir.lower()}"
    elif root == "TropicalCycloneSIGMET":
        gml_id = f"sigmet.tc.{fir.lower()}"
    else:
        gml_id = f"sigmet.basic.{fir.lower()}"

    if cancel:
        from tac2iwxxm.time_anchor import iso_stamp

        c_begin = iso_stamp(
            ir,
            int(ir["cancelled_from_day"]),
            int(ir["cancelled_from_hour"]),
            int(ir["cancelled_from_minute"]),
            legacy="2012-08",
            period_start_day=int(ir["cancelled_from_day"]),
        )
        c_end = iso_stamp(
            ir,
            int(ir["cancelled_to_day"]),
            int(ir["cancelled_to_hour"]),
            int(ir["cancelled_to_minute"]),
            legacy="2012-08",
            period_start_day=int(ir["cancelled_from_day"]),
        )
        head = sigmet_header_units(ir, ns=ns, gml_id=gml_id, issue=issue).format(
            cancel_attr='\n    isCancelReport="true"'
        )
        return (
            head
            + f"""  <iwxxm:validPeriod>
    <gml:TimePeriod gml:id="t.valid">
      <gml:beginPosition>{begin}</gml:beginPosition>
      <gml:endPosition>{end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:validPeriod>
  <iwxxm:cancelledReportSequenceNumber>{sequence_number(ir, "cancelled_sequence")}</iwxxm:cancelledReportSequenceNumber>
  <iwxxm:cancelledReportValidPeriod>
    <gml:TimePeriod gml:id="t.cancelled">
      <gml:beginPosition>{c_begin}</gml:beginPosition>
      <gml:endPosition>{c_end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:cancelledReportValidPeriod>
{sigmet_moved_to_fir_xml(ir)}</iwxxm:{root}>
"""
        )

    if ir.get("no_weather"):
        head = sigmet_header_units(ir, ns=ns, gml_id=gml_id, issue=issue).format(cancel_attr="")
        return (
            head
            + f"""  <iwxxm:validPeriod>
    <gml:TimePeriod gml:id="t.valid">
      <gml:beginPosition>{begin}</gml:beginPosition>
      <gml:endPosition>{end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:validPeriod>
</iwxxm:{root}>
"""
        )

    phenom = sigmet_phenomenon_href(str(ir["phenomenon"]))
    intensity = str(ir.get("intensity_change", "NO_CHANGE"))
    locations_raw = ir.get("locations")
    locations: list[dict[str, Any]] = []
    if isinstance(locations_raw, list):
        locations.extend(
            cast(dict[str, Any], item) for item in cast(list[Any], locations_raw) if isinstance(item, dict)
        )
    use_locations = len(locations) >= 1
    is_tc = root == "TropicalCycloneSIGMET"
    eggx = is_wmo_sigmet_va_eggx(ir)
    volcano_xml = sigmet_volcano_xml(ir) if root == "VolcanicAshSIGMET" else ""
    need_metce = is_tc or bool(volcano_xml)
    extra_xmlns = '\n    xmlns:metce="http://def.wmo.int/metce/2013"' if need_metce else ""
    motion = sigmet_motion_xml(ir)
    head = sigmet_header_units(ir, ns=ns, gml_id=gml_id, issue=issue, extra_xmlns=extra_xmlns).format(cancel_attr="")

    if use_locations:
        ring_norm = is_wmo_sigmet_multi_location_va_yudd(ir)
        collections = "".join(
            sigmet_location_analysis_xml(
                loc,
                fir=fir,
                index=i,
                issue=issue,
                begin=begin,
                end=end,
                wmo_multi_location_va_ring=ring_norm,
                wmo_va_eggx_ring=eggx,
            )
            for i, loc in enumerate(locations)
        )
        return (
            head
            + f"""  <iwxxm:validPeriod>
    <gml:TimePeriod gml:id="t.valid">
      <gml:beginPosition>{begin}</gml:beginPosition>
      <gml:endPosition>{end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:validPeriod>
  <iwxxm:phenomenon xlink:href="{escape(phenom)}"/>
{collections}{volcano_xml}</iwxxm:{root}>
"""
        )

    geometry = sigmet_geometry_xml(ir, fir=fir)
    time_indicator = str(ir.get("time_indicator", "OBSERVATION" if is_tc else "FORECAST"))
    tc_pos = sigmet_tc_position_xml(ir, gid=f"tc.pos.{fir.lower()}") if is_tc else ""
    fcst = (
        sigmet_tc_forecast_xml(ir, fir=fir, begin=begin)
        if is_tc
        else sigmet_forecast_position_xml(ir, fir=fir, begin=begin)
    )
    tc_name_xml = sigmet_tropical_cyclone_xml(ir) if is_tc else ""
    # Vendor A6-2-TC omits intensityChange when NO_CHANGE (#835).
    intensity_attr = "" if is_tc and intensity == "NO_CHANGE" else f' intensityChange="{escape(intensity)}"'
    hazard_hhmm = ir.get("hazard_hhmm")
    phenom_time = (
        f"""
          <iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="t.obs.{fir.lower()}">
              <gml:timePosition>{time_near_validity_start(begin, str(hazard_hhmm)) if hazard_hhmm else issue}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>"""
        if is_tc or hazard_hhmm
        else """
          <iwxxm:phenomenonTime nilReason="http://codes.wmo.int/common/nil/missing"/>"""
    )
    return (
        head
        + f"""  <iwxxm:validPeriod>
    <gml:TimePeriod gml:id="t.valid">
      <gml:beginPosition>{begin}</gml:beginPosition>
      <gml:endPosition>{end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:validPeriod>
  <iwxxm:phenomenon xlink:href="{escape(phenom)}"/>
  <iwxxm:analysisCollection>
    <iwxxm:analysisAndForecastPositionAnalysis gml:id="analysis.{fir.lower()}">
      <iwxxm:analysis>
        <iwxxm:SIGMETEvolvingConditionCollection gml:id="evolving.{fir.lower()}" timeIndicator="{escape(time_indicator)}">{phenom_time}
          <iwxxm:member>
            <iwxxm:SIGMETEvolvingCondition gml:id="cond.{fir.lower()}"{intensity_attr}>{tc_pos}{geometry}{motion}
            </iwxxm:SIGMETEvolvingCondition>
          </iwxxm:member>
        </iwxxm:SIGMETEvolvingConditionCollection>
      </iwxxm:analysis>{fcst}
    </iwxxm:analysisAndForecastPositionAnalysis>
  </iwxxm:analysisCollection>{tc_name_xml}{volcano_xml}</iwxxm:{root}>
"""
    )


__all__ = ["emit_sigmet_annex3"]
