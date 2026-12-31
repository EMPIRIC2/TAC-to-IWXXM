"""Write the placeholder document of a failed translation."""

from __future__ import annotations

import re
from datetime import UTC, datetime
from xml.sax.saxutils import escape

from tac2iwxxm.convert.failed_report import (
    IWXXM_NAMESPACES,
    NIL_MISSING,
    REPORT_ELEMENTS,
    advisory_centre,
    unit_xml,
    valid_period_xml,
)
from tac2iwxxm.location_indicator import location_indicator_xml

_STATION_AFTER_PRODUCT = re.compile(
    r"^\s*(?:METAR|SPECI|TAF)\s+(?:COR\s+)?(?P<station>[A-Z][A-Z0-9]{3})\b",
    re.IGNORECASE,
)


_ATS_UNIT = re.compile(r"\b([A-Z]{4})\s+(?:SIGMET|AIRMET)\b")


def _quarantine_identity(product: str, tac: str, now: str) -> str:
    """
    Extra identity elements required on a failed shell.

    Parameters
    ----------
    product : str
        F6 product code.

    tac : str
        Original TAC text.

    now : str
        Issue timestamp.

    Returns
    -------
    str
        Identity XML, or an empty string when the shell already has its fields.
    """
    if product == "TAF":
        return valid_period_xml(tac=tac, now=now)
    if product in {"SIGMET", "AIRMET"}:
        unit = _ATS_UNIT.search(tac)
        name = unit.group(1) if unit else None
        unit_element = unit_xml(tag="issuingAirTrafficServicesUnit", name=name, unit_type="FIC")
        return unit_element + valid_period_xml(tac=tac, now=now)
    centres = {
        "VAA": ("issuingVolcanicAshAdvisoryCentre", "VAAC", "OTHER:VAAC"),
        "TCA": ("issuingTropicalCycloneAdvisoryCentre", "TCAC", "OTHER:TCAC"),
        "SWXA": ("issuingSpaceWeatherCentre", "SWXC", "OTHER:SWXC"),
    }
    spec = centres.get(product)
    if spec is None:
        return ""
    tag, label, unit_type = spec
    return unit_xml(tag=tag, name=advisory_centre(tac=tac, label=label), unit_type=unit_type)


def _failed_vona_xml(tac: str, *, ns: str, time_block: str) -> str:
    """
    Write the shell of a VONA that could not be translated.

    A VONA is a feature collection, not a report, so the schema gives it no
    ``translationFailedTAC`` attribute. The TAC is kept in ``remarks``.

    Parameters
    ----------
    tac : str
        Original TAC text.
    ns : str
        IWXXM namespace.
    time_block : str
        ``issueTime`` element.

    Returns
    -------
    str
        Valid notice with nil elements and the TAC.
    """
    centre = unit_xml(tag="originatingCentre", name=advisory_centre(tac=tac, label="SVO"), unit_type="OTHER:SVO")

    def _nil(*tags: str) -> str:
        """
        Write elements with the reason ``missing``.

        Parameters
        ----------
        *tags : str
            Local element names.

        Returns
        -------
        str
            One line for each element.
        """
        return "".join(f'  <iwxxm:{tag} nilReason="{NIL_MISSING}"/>\n' for tag in tags)

    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<iwxxm:VolcanoObservatoryNoticeForAviation xmlns:iwxxm="{ns}" '
        'xmlns:gml="http://www.opengis.net/gml/3.2" '
        'xmlns:aixm="http://www.aixm.aero/schema/5.1.1" '
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
        'gml:id="vona.translation.failed" reportStatus="NORMAL" permissibleUsage="OPERATIONAL">\n'
        '  <gml:identifier codeSpace="http://vona/centre">vona.translation.failed</gml:identifier>\n'
        f"{time_block}{centre}"
        "  <iwxxm:phenomenonCategory>volcanicObservations</iwxxm:phenomenonCategory>\n"
        f"{_nil('feature', 'stateOrRegion', 'noticeNumber')}"
        f'  <iwxxm:currentColourCode xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
        f'  <iwxxm:previousColourCode xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
        f"{_nil('contacts')}"
        f"  <iwxxm:remarks>translationFailedTAC: {escape(' '.join(tac.split()))}</iwxxm:remarks>\n"
        f"{_nil('nextNotice')}"
        "</iwxxm:VolcanoObservatoryNoticeForAviation>\n"
    )


def failed_report_document(
    product: str,
    tac: str,
    iwxxm_version: str,
    *,
    bulletin_id: str | None = None,
    centre_designator: str | None = None,
    centre_name: str | None = None,
) -> str:
    """
    Emit official-shaped quarantine shell with ``@translationFailedTAC``.

    Parameters
    ----------
    product : str
        F6 product code.

    tac : str
        Original TAC text (stored on translationFailedTAC).

    iwxxm_version : str
        IWXXM release line for namespace.

    Returns
    -------
    str
        Quarantine IWXXM document (no operational observation/baseForecast).
    """
    from xml.sax.saxutils import escape

    root = REPORT_ELEMENTS.get(product, product)
    ns = IWXXM_NAMESPACES.get(iwxxm_version, IWXXM_NAMESPACES["2025-2"])
    gml_id = f"{product.lower()}.translation.failed"
    quotes = {'"': "&quot;"}
    failed_tac = escape(" ".join(tac.split()), quotes)
    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    designator = centre_designator or ""
    centre = centre_name or ""
    # Common.Report-1: a translated report must carry all five translation attributes.
    # A value that is not known (no heading, no centre set) is written empty.
    bulletin_attr = f'translatedBulletinID="{escape(bulletin_id or "", quotes)}" '
    centre_attr = (
        f'translationCentreDesignator="{escape(designator, quotes)}" translationCentreName="{escape(centre, quotes)}" '
    )
    station_m = _STATION_AFTER_PRODUCT.search(tac)
    station = station_m.group("station").upper() if station_m else "YUDO"
    aerodrome = ""
    if product in {"METAR", "SPECI", "TAF"}:
        aerodrome = f"""  <iwxxm:aerodrome>
    <aixm:AirportHeliport gml:id="ad.{station.lower()}">
      <aixm:timeSlice>
        <aixm:AirportHeliportTimeSlice gml:id="ad.ts.{station.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:designator>{station}</aixm:designator>{location_indicator_xml(station)}
        </aixm:AirportHeliportTimeSlice>
      </aixm:timeSlice>
    </aixm:AirportHeliport>
  </iwxxm:aerodrome>
"""
    time_block = f"""  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>{now}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
"""
    if product == "VONA":
        return _failed_vona_xml(tac, ns=ns, time_block=time_block)
    if product in {"METAR", "SPECI"}:
        # Schema order: issueTime, aerodrome, observationTime.
        aerodrome += f"""  <iwxxm:observationTime>
    <gml:TimeInstant gml:id="t.obs">
      <gml:timePosition>{now}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:observationTime>
"""
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<iwxxm:{root} xmlns:iwxxm="{ns}" '
        'xmlns:gml="http://www.opengis.net/gml/3.2" '
        'xmlns:aixm="http://www.aixm.aero/schema/5.1.1" '
        'xmlns:xlink="http://www.w3.org/1999/xlink" '
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
        f'gml:id="{gml_id}" '
        'reportStatus="NORMAL" '
        'permissibleUsage="OPERATIONAL" '
        f"{bulletin_attr}"
        f'translatedBulletinReceptionTime="{now}" '
        f"{centre_attr}"
        f'translationTime="{now}" '
        f'translationFailedTAC="{failed_tac}">\n'
        f"{time_block}{aerodrome}{_quarantine_identity(product, tac, now)}"
        f"</iwxxm:{root}>\n"
    )


__all__ = ["failed_report_document"]
