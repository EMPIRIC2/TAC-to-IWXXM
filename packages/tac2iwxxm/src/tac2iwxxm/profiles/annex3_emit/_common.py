"""Shared constants and helpers for annex3 product emitters."""

from __future__ import annotations

from typing import Any
from xml.sax.saxutils import escape

_NS = {
    "2025-2": "http://icao.int/iwxxm/2025-2",
    "2023-1": "http://icao.int/iwxxm/2023-1",
    "3.0.0": "http://icao.int/iwxxm/3.0",
}

_CLOUD_HREF = "http://codes.wmo.int/49-2/CloudAmountReportedAtAerodrome/{amt}"
_CLOUD_TYPE_HREF = "http://codes.wmo.int/49-2/SigConvectiveCloudType/{ctype}"
_WX_HREF = "http://codes.wmo.int/306/4678/{code}"
_SIG_PHENOM_HREF = "http://codes.wmo.int/49-2/SigWxPhenomena/{code}"
_AIR_PHENOM_HREF = "http://codes.wmo.int/49-2/AirWxPhenomena/{code}"

# WMO 49-2 SigWxPhenomena local names (IWXXM 2025-2 / 2023-1 rule RDF).
_SIG_WX_PHENOMENA_CODES = frozenset(
    {
        "EMBD_TS",
        "EMBD_TSGR",
        "FRQ_TS",
        "FRQ_TSGR",
        "HVY_DS",
        "HVY_SS",
        "OBSC_TS",
        "OBSC_TSGR",
        "RDOACT_CLD",
        "SEV_ICE",
        "SEV_ICE_FZRA",
        "SEV_MTW",
        "SEV_TURB",
        "SQL_TS",
        "SQL_TSGR",
        "TC",
        "VA",
    }
)

_YUDO_NAME = "DONLON/INTERNATIONAL"
_YUDO_POS = "12.34 -12.34"
_YUDO_ELEV_M = "12"

# Stable TimeInstant ids for WMO sigmet-multi-location-VA (second collection xlink reuse).
_WMO_MULTI_VA_OBS_TIME_ID = "uuid.5299e948-f719-4fd2-85fc-20ad96644250"
_WMO_MULTI_VA_FCST_TIME_ID = "uuid.cce9b23a-d604-4194-8f73-2b7357ee4a9c"


def _ns(iwxxm_version: str) -> str:
    """
    Internal helper ``_ns``.

    Parameters
    ----------
    iwxxm_version : str
        Argument ``iwxxm_version``.

    Returns
    -------
    str
        Return value.
    """
    ns = _NS.get(iwxxm_version)
    if ns is None:
        raise ValueError(f"unsupported iwxxm_version for annex3 emit: {iwxxm_version}")
    return ns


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


def _sigmet_phenomenon_href(code: str) -> str:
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
    if token in _SIG_WX_PHENOMENA_CODES:
        return _SIG_PHENOM_HREF.format(code=token)
    return _AIR_PHENOM_HREF.format(code=token)


_NIL_HREF = "http://codes.wmo.int/common/nil/{reason}"


def _nil_attr(reason: str, *, nillable: bool = False) -> str:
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
    >>> _nil_attr("unknown")
    ' nilReason="http://codes.wmo.int/common/nil/unknown"'
    """
    nil = ' xsi:nil="true"' if nillable else ""
    return f' nilReason="{_NIL_HREF.format(reason=reason)}"{nil}'


def _next_advisory_xml(ir: dict[str, Any]) -> str:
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
    return f"\n    <iwxxm:nextAdvisoryTime{_nil_attr(str(reason))}/>" if reason else ""


def _phenomenon_time_xml(time_iso: object, *, gid: str) -> str:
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
        return f"\n            <iwxxm:phenomenonTime{_nil_attr('missing')}/>"
    return f"""
            <iwxxm:phenomenonTime>
                <gml:TimeInstant gml:id="{gid}">
                    <gml:timePosition>{escape(str(time_iso))}</gml:timePosition>
                </gml:TimeInstant>
            </iwxxm:phenomenonTime>"""


__all__ = [
    "_AIR_PHENOM_HREF",
    "_CLOUD_HREF",
    "_CLOUD_TYPE_HREF",
    "_NIL_HREF",
    "_NS",
    "_SIG_PHENOM_HREF",
    "_SIG_WX_PHENOMENA_CODES",
    "_WMO_MULTI_VA_FCST_TIME_ID",
    "_WMO_MULTI_VA_OBS_TIME_ID",
    "_WX_HREF",
    "_YUDO_ELEV_M",
    "_YUDO_NAME",
    "_YUDO_POS",
    "_fmt_coord",
    "_next_advisory_xml",
    "_nil_attr",
    "_ns",
    "_phenomenon_time_xml",
    "_sigmet_phenomenon_href",
]
