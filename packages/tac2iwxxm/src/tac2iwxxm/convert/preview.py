"""Write the stand-in document that a preview shows when the conversion fails."""

from __future__ import annotations

from xml.sax.saxutils import escape

from tac2iwxxm.convert.failed_report import IWXXM_NAMESPACES, NIL_MISSING, REPORT_ELEMENTS
from tac2iwxxm.taf_time_links import failed_preview_nil_element

_REASON_LIMIT = 240


def preview_stub_xml(product: str, iwxxm_version: str, reason: str) -> str:
    """
    Write a small document with the reason for the failure. It is not for publication.

    Parameters
    ----------
    product : str
        Product code, such as ``METAR``. An unknown one gives a METAR document.

    iwxxm_version : str
        IWXXM version, such as ``2025-2``.

    reason : str
        Why the conversion failed. Long text is cut.

    Returns
    -------
    str
        IWXXM-looking document with one nil element and the reason in a comment.

    Examples
    --------
    >>> xml = preview_stub_xml(product="TAF", iwxxm_version="2025-2", reason="no validity period")
    >>> print(xml.splitlines()[2])
      <!-- soft-preview: no validity period -->
    """
    root = REPORT_ELEMENTS.get(product.upper(), "METAR")
    namespace = IWXXM_NAMESPACES.get(iwxxm_version, IWXXM_NAMESPACES["2025-2"])
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<iwxxm:{root} xmlns:iwxxm="{namespace}" xmlns:gml="http://www.opengis.net/gml/3.2" '
        f'gml:id="{root.lower()}.preview.failed" reportStatus="NORMAL">\n'
        f"  <!-- soft-preview: {escape(data=reason[:_REASON_LIMIT])} -->\n"
        f'  <iwxxm:{failed_preview_nil_element(product=product)} nilReason="{NIL_MISSING}"/>\n'
        f"</iwxxm:{root}>\n"
    )


__all__ = ["preview_stub_xml"]
