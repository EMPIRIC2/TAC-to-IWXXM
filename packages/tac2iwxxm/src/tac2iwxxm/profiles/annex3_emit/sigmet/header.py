"""Write the first elements of a SIGMET: the units, the number and the times."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.sigmet.wmo_examples import (
    is_wmo_sigmet_multi_location_va_yudd,
    is_wmo_sigmet_va_eggx,
)


def hazard_stamp(ir: dict[str, Any], prefix: str) -> tuple[str, str, str]:
    """
    Make the issue time and the valid period of a SIGMET or AIRMET.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.
    prefix : str
        Root element name. The function does not use it.

    Returns
    -------
    tuple[str, str, str]
        Issue time, start and end.

    Examples
    --------
    >>> report = {"product": "SIGMET", "valid_from_day": 30, "valid_from_hour": 12, "valid_from_minute": 0}
    >>> report.update({"valid_to_day": 30, "valid_to_hour": 16, "valid_to_minute": 0})
    >>> hazard_stamp(report, "sigmet")
    ('2012-08-30T12:00:00Z', '2012-08-30T12:00:00Z', '2012-08-30T16:00:00Z')
    """
    from tac2iwxxm.time_anchor import iso_stamp

    if is_wmo_sigmet_multi_location_va_yudd(ir) or is_wmo_sigmet_va_eggx(ir):
        # Vendor VA-EGGX + multi-location-VA use 2018-07 (#809 / #856).
        legacy = "2018-07"
    elif ir["product"] == "SIGMET":
        legacy = "2012-08"
    else:
        legacy = "2014-05"
    from_day = int(ir["valid_from_day"])
    issue = iso_stamp(
        ir,
        from_day,
        int(ir["valid_from_hour"]),
        int(ir["valid_from_minute"]),
        legacy=legacy,
        period_start_day=from_day,
    )
    begin = issue
    end = iso_stamp(
        ir,
        int(ir["valid_to_day"]),
        int(ir["valid_to_hour"]),
        int(ir["valid_to_minute"]),
        legacy=legacy,
        period_start_day=from_day,
    )
    return issue, begin, end


def sigmet_root_name(ir: dict[str, Any]) -> str:
    """
    Name the root element of a SIGMET.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        Element name.

    Examples
    --------
    >>> sigmet_root_name({"phenomenon": "VA"}), sigmet_root_name({"phenomenon": "SEV_TURB"})
    ('VolcanicAshSIGMET', 'SIGMET')
    """
    if ir.get("phenomenon") == "TC" or ir.get("iwxxm_root") == "TropicalCycloneSIGMET":
        return "TropicalCycloneSIGMET"
    if ir.get("phenomenon") == "VA" or ir.get("iwxxm_root") == "VolcanicAshSIGMET":
        return "VolcanicAshSIGMET"
    return "SIGMET"


def sigmet_header_units(
    ir: dict[str, Any],
    *,
    ns: str,
    gml_id: str,
    issue: str,
    extra_xmlns: str = "",
) -> str:
    """
    Write the root element and the units that issue a SIGMET.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.
    ns : str
        IWXXM namespace.
    gml_id : str
        Identifier of the document.
    issue : str
        Issue time.
    extra_xmlns : str, optional
        More namespace declarations.

    Returns
    -------
    str
        XML text from the root element to the flight information region.

    Examples
    --------
    >>> xml = sigmet_header_units(
    ...     {"product": "SIGMET", "fir": "TTZP", "mwo": "TTPP", "sequence": 1},
    ...     ns="http://icao.int/iwxxm/2025-2",
    ...     gml_id="sigmet.1",
    ...     issue="2026-12-30T10:00:00Z",
    ... )
    >>> "TTPP MWO" in xml
    True
    """
    fir = str(ir["fir"])
    mwo = str(ir["mwo"])
    root = sigmet_root_name(ir)
    override = ir.get("report_status")
    status = str(override) if override in {"NORMAL", "AMENDMENT", "CORRECTION"} else "NORMAL"
    # Default synthetic display names from designators; WMO VA-EGGX / multi-location
    # stems use long ATS/MWO names from the vendor examples (S02.M1 / #809 / #856).
    if is_wmo_sigmet_multi_location_va_yudd(ir) or is_wmo_sigmet_va_eggx(ir):
        atsu_name = "SHANWICK OCEANIC AREA CONTROL CENTRE"
        atsu_type = "ATCC"
        mwo_name = "UK METEOROLOGICAL OFFICE - EXETER"
    else:
        atsu_name = f"{fir} FIC"
        atsu_type = "FIC"
        mwo_name = f"{mwo} MWO"
    # Vendor A6-2-TC + VA-EGGX use AIXM ``FIR`` (not OTHER:FIR_UIR) for ATS region.
    airspace_type = "FIR" if root == "TropicalCycloneSIGMET" or is_wmo_sigmet_va_eggx(ir) else "OTHER:FIR_UIR"
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:{root} xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"{extra_xmlns}
    gml:id="{gml_id}"
    reportStatus="{status}"
    permissibleUsage="OPERATIONAL"{{cancel_attr}}>
  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>{issue}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
  <iwxxm:issuingAirTrafficServicesUnit>
    <aixm:Unit gml:id="unit.atsu.{fir.lower()}">
      <aixm:timeSlice>
        <aixm:UnitTimeSlice gml:id="unit.atsu.ts.{fir.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:name>{escape(atsu_name)}</aixm:name>
          <aixm:type>{escape(atsu_type)}</aixm:type>
          <aixm:designator>{escape(fir)}</aixm:designator>
        </aixm:UnitTimeSlice>
      </aixm:timeSlice>
    </aixm:Unit>
  </iwxxm:issuingAirTrafficServicesUnit>
  <iwxxm:originatingMeteorologicalWatchOffice>
    <aixm:Unit gml:id="unit.mwo.{mwo.lower()}">
      <aixm:timeSlice>
        <aixm:UnitTimeSlice gml:id="unit.mwo.ts.{mwo.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:name>{escape(mwo_name)}</aixm:name>
          <aixm:type>MWO</aixm:type>
          <aixm:designator>{escape(mwo)}</aixm:designator>
        </aixm:UnitTimeSlice>
      </aixm:timeSlice>
    </aixm:Unit>
  </iwxxm:originatingMeteorologicalWatchOffice>
  <iwxxm:issuingAirTrafficServicesRegion>
    <aixm:Airspace gml:id="as.{fir.lower()}">
      <aixm:timeSlice>
        <aixm:AirspaceTimeSlice gml:id="as.ts.{fir.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:type>{airspace_type}</aixm:type>
          <aixm:designator>{escape(fir)}</aixm:designator>
          <aixm:name>{escape(str(ir.get("fir_name", fir)))}</aixm:name>
        </aixm:AirspaceTimeSlice>
      </aixm:timeSlice>
    </aixm:Airspace>
  </iwxxm:issuingAirTrafficServicesRegion>
  <iwxxm:sequenceNumber>{sequence_number(ir, "sequence")}</iwxxm:sequenceNumber>
"""


def near_validity_start(begin: str, hhmm: str, *, after: bool = False) -> str:
    """
    Date and time for a TAC time that has no day.

    Parameters
    ----------
    begin : str
        Start of validity as an ISO 8601 time.
    hhmm : str
        Hour and minute from the TAC.
    after : bool, optional
        True for a forecast position, which is never before the start of validity.

    Returns
    -------
    str
        The time nearest to ``begin``, or the first one after it.

    Examples
    --------
    >>> near_validity_start("2026-01-01T00:10:00Z", "2350")
    '2025-12-31T23:50:00Z'
    >>> near_validity_start("2026-01-01T22:00:00Z", "0200", after=True)
    '2026-01-02T02:00:00Z'
    """
    start = datetime.strptime(begin, "%Y-%m-%dT%H:%M:%SZ")
    minutes = int(hhmm[:2]) * 60 + int(hhmm[2:4]) - start.hour * 60 - start.minute
    minutes = minutes % 1440 if after else (minutes + 720) % 1440 - 720
    return (start + timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")


def sequence_number(ir: dict[str, Any], key: str) -> str:
    """
    Sequence number as in the TAC, with its series letter.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation.
    key : str
        ``sequence`` or ``cancelled_sequence``.

    Returns
    -------
    str
        Text such as ``5``, ``A3`` or ``XRAY 1``.

    Examples
    --------
    >>> sequence_number({"sequence": 3, "sequence_label": "A3"}, "sequence")
    'A3'
    >>> sequence_number({"sequence": 2, "sequence_label": "02"}, "sequence")
    '2'
    """
    label = str(ir.get(f"{key}_label", ""))
    return str(int(ir[key])) if label.isdigit() or not label else escape(label)


__all__ = ["hazard_stamp", "near_validity_start", "sequence_number", "sigmet_header_units", "sigmet_root_name"]
