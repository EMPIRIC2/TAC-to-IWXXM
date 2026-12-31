"""Write small pieces of XML that several products share."""

from __future__ import annotations

from typing import Any
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.code_lists import (
    AIR_PHENOM_HREF,
    NAMESPACES,
    NIL_HREF,
    SIG_PHENOM_HREF,
    SIG_WX_PHENOMENA_CODES,
)


def namespace_of(iwxxm_version: str) -> str:
    """
    Give the XML namespace of an IWXXM version.

    Parameters
    ----------
    iwxxm_version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    str
        Address of the namespace.

    Examples
    --------
    >>> namespace_of("2025-2")
    'http://icao.int/iwxxm/2025-2'
    """
    ns = NAMESPACES.get(iwxxm_version)
    if ns is None:
        raise ValueError(f"unsupported iwxxm_version for annex3 emit: {iwxxm_version}")
    return ns


def format_coordinate(value: float) -> str:
    """
    Write degrees with two decimals, or with none for a whole number.

    Parameters
    ----------
    value : float
        Latitude or longitude in degrees.

    Returns
    -------
    str
        The number as text.

    Examples
    --------
    >>> format_coordinate(-73.5), format_coordinate(12.0)
    ('-73.50', '12')
    """
    text = f"{value:.2f}"
    if text.endswith(".00"):
        return text[:-3]
    return text


def sigmet_phenomenon_href(code: str) -> str:
    """
    Build the IWXXM phenomenon ``xlink:href`` for a SIGMET IR code.

    Prefers SigWxPhenomena when the code is in that list. Otherwise uses
    AirWxPhenomena so national SIGMET TAC that carries AIRMET vocabulary
    (for example ``OCNL TS``) still emits a resolvable WMO codelist value.

    Parameters
    ----------
    code : str
        IR phenomenon local name (for example ``SEV_MTW`` or ``OCNL_TS``).

    Returns
    -------
    str
        Absolute ``codes.wmo.int`` href for the phenomenon.
    """
    token = str(code or "").strip()
    if token in SIG_WX_PHENOMENA_CODES:
        return SIG_PHENOM_HREF.format(code=token)
    return AIR_PHENOM_HREF.format(code=token)


def nil_attribute(reason: str, *, nillable: bool = False) -> str:
    """
    Return the ``nilReason`` attribute for an element with no value.

    Parameters
    ----------
    reason : str
        Member of the WMO ``common/nil`` code list.

    nillable : bool, optional
        ``True`` adds ``xsi:nil``, which a nillable element with a numeric or
        geometry type needs.

    Returns
    -------
    str
        Attribute text with a leading space.

    Examples
    --------
    >>> nil_attribute("unknown")
    ' nilReason="http://codes.wmo.int/common/nil/unknown"'
    """
    nil = ' xsi:nil="true"' if nillable else ""
    return f' nilReason="{NIL_HREF.format(reason=reason)}"{nil}'


def next_advisory_xml(ir: dict[str, Any]) -> str:
    """
    Write ``iwxxm:nextAdvisoryTime`` for a VAA or TCA.

    ``NO LATER THAN`` and ``WILL BE ISSUED BY`` give a latest time, which the
    schema marks with ``indeterminatePosition="before"``.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed advisory.

    Returns
    -------
    str
        The element, or ``""`` when the TAC has no such line.
    """
    if ir.get("next_advisory_time"):
        before = ' indeterminatePosition="before"' if ir.get("next_advisory_before") else ""
        return f"""
    <iwxxm:nextAdvisoryTime>
        <gml:TimeInstant gml:id="t.next">
            <gml:timePosition{before}>{escape(str(ir["next_advisory_time"]))}</gml:timePosition>
        </gml:TimeInstant>
    </iwxxm:nextAdvisoryTime>"""
    reason = ir.get("next_advisory_nil_reason") or ("inapplicable" if ir.get("next_advisory_nil") else None)
    return f"\n    <iwxxm:nextAdvisoryTime{nil_attribute(str(reason))}/>" if reason else ""


def phenomenon_time_xml(time_iso: object, *, gid: str) -> str:
    """
    Write ``iwxxm:phenomenonTime``, nil ``missing`` when the TAC has no time.

    Parameters
    ----------
    time_iso : object
        ISO time or ``None``.

    gid : str
        ``gml:id`` of the time instant.

    Returns
    -------
    str
        The element.
    """
    if not time_iso:
        return f"\n            <iwxxm:phenomenonTime{nil_attribute('missing')}/>"
    return f"""
            <iwxxm:phenomenonTime>
                <gml:TimeInstant gml:id="{gid}">
                    <gml:timePosition>{escape(str(time_iso))}</gml:timePosition>
                </gml:TimeInstant>
            </iwxxm:phenomenonTime>"""


__all__ = [
    "format_coordinate",
    "namespace_of",
    "next_advisory_xml",
    "nil_attribute",
    "phenomenon_time_xml",
    "sigmet_phenomenon_href",
]
