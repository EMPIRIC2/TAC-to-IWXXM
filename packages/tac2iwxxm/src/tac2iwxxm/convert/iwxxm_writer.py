"""Write the IWXXM document of a report and compress it."""

from __future__ import annotations

import gzip
import re
from typing import Any
from xml.sax.saxutils import escape

from tac2iwxxm.emit_map import emit_with_map
from tac2iwxxm.profiles.annex3_emit import emit_swxa_annex3, emit_vona_annex3

_ROOT_OPEN = re.compile(r"(<iwxxm:[A-Za-z]+\b)([^>]*)(>)", re.DOTALL)


def write_report_xml(product: str, profile: str, ir: dict[str, Any], iwxxm_version: str) -> str:
    """
    Write the XML of a report with the writer of its product.

    Parameters
    ----------
    product : str
        Product name, such as ``METAR``.
    profile : str
        Profile name.
    ir : dict[str, Any]
        Values read from the report.
    iwxxm_version : str
        IWXXM version.

    Returns
    -------
    str
        IWXXM document.

    Examples
    --------
    >>> write_report_xml("NOTAM", "ICAO_2025", {}, "2025-2")
    Traceback (most recent call last):
        ...
    ValueError: no emitter for product 'NOTAM'
    """
    if product in {"METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "VAA", "TCA"}:
        # : core F6 products emit via YAML maps (python plugins remain builders).
        return emit_with_map(ir, product=product, profile=profile, iwxxm_version=iwxxm_version)
    if product == "SWXA":
        return emit_swxa_annex3(ir, iwxxm_version=iwxxm_version)
    if product == "VONA":
        return emit_vona_annex3(ir, iwxxm_version=iwxxm_version)
    raise ValueError(f"no emitter for product {product!r}")


def inject_translation_centre(
    xml: str,
    *,
    designator: str,
    name: str,
    heading: tuple[str, str] | None = None,
) -> str:
    """
    Insert ``translationCentre*`` attributes on the IWXXM root element.

    Parameters
    ----------
    xml : str
        Successful convert document (not a quarantine shell).
    designator : str
        ``translationCentreDesignator`` value.
    name : str
        ``translationCentreName`` value.

    Returns
    -------
    str
        XML with centre attributes on the first ``iwxxm:*`` root start tag.
    """
    quotes = {'"': "&quot;"}
    extra = (
        f'\n    translationCentreDesignator="{escape(designator, quotes)}"'
        f'\n    translationCentreName="{escape(name, quotes)}"'
    )
    if heading is not None:
        bulletin_id, translation_time = heading
        extra += (
            f'\n    translatedBulletinID="{escape(bulletin_id)}"'
            f'\n    translatedBulletinReceptionTime="{escape(translation_time)}"'
            f'\n    translationTime="{escape(translation_time)}"'
        )
    match = _ROOT_OPEN.search(xml)
    if match is None:
        return xml
    return xml[: match.start()] + match.group(1) + match.group(2) + extra + match.group(3) + xml[match.end() :]


def compress_xml(xml: str | None, suggested_filename: str | None) -> bytes | None:
    """
    Gzip the IWXXM text when there is a suggested name.

    Parameters
    ----------
    xml : str | None
        IWXXM document text.

    suggested_filename : str | None
        Guideline filename, or ``None``.

    Returns
    -------
    bytes | None
        Compressed document, or ``None`` when there is nothing to compress.

    Examples
    --------
    >>> compress_xml(None, None) is None
    True
    """
    if xml and suggested_filename:
        return gzip.compress(xml.encode("utf-8"))
    return None


__all__ = ["compress_xml", "inject_translation_centre", "write_report_xml"]
