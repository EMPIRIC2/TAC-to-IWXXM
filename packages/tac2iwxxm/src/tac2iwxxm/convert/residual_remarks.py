"""Report the parts of a TAC that could not be decoded and have no place in the IWXXM."""

from __future__ import annotations

from tac2iwxxm.decode import decode_tac
from tac2iwxxm.models import ConvertIssue


def undecoded_text_issue(tac: str, *, product: str) -> ConvertIssue | None:
    """
    Say that the TAC has undecoded text, which the IWXXM leaves out.

    Parameters
    ----------
    tac : str
        Original TAC text.

    product : str
        Product code, such as ``METAR``.

    Returns
    -------
    ConvertIssue | None
        The note, or ``None`` when the decoder read each group.

    Examples
    --------
    >>> tac = "METAR KJFK 251451Z 18005KT 10SM FEW050 ZZZZ 22/12 A2992="
    >>> undecoded_text_issue(tac=tac, product="METAR").code
    'RESIDUALS_PROPAGATED_TO_REMARKS'
    """
    decoded = decode_tac(tac=tac, product=product)
    if not any(residual.text.strip() for residual in decoded.residuals):
        return None
    return ConvertIssue(
        severity="info",
        code="RESIDUALS_PROPAGATED_TO_REMARKS",
        message=(
            "propagate_residuals_to_remarks is enabled and decode residuals exist, "
            "but this profile has no XML remarks / humanReadableText target "
            "(no XML target on annex3); residuals remain diagnostic-only"
        ),
        location="remarks",
    )


__all__ = ["undecoded_text_issue"]
