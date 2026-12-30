"""Copy the parts of a TAC that could not be decoded into the remarks of the IWXXM."""

from __future__ import annotations

from typing import Any

from tac2iwxxm.decode import decode_tac
from tac2iwxxm.models import ConvertIssue
from tac2iwxxm.profile_registry import EMIT_CA_ECCC, EMIT_IWXXM_US

_PROFILES_WITH_REMARKS = frozenset({EMIT_IWXXM_US, EMIT_CA_ECCC})


def resolve_propagate_residuals_to_remarks(profile: str, value: bool | None) -> bool:
    """
    Return whether undecoded text goes into the remarks.

    Parameters
    ----------
    profile : str
        Not used, because no profile turns this on by default. Kept for existing callers.

    value : bool | None
        Choice of the caller, or ``None`` when there is none.

    Returns
    -------
    bool
        The choice of the caller, or ``False`` without one.

    Examples
    --------
    >>> resolve_propagate_residuals_to_remarks(profile="annex3", value=None)
    False
    >>> resolve_propagate_residuals_to_remarks(profile="annex3", value=True)
    True
    """
    return bool(value)


def apply_propagate_residuals(
    tac: str, *, product: str, profile_l: str, ir: dict[str, Any]
) -> tuple[dict[str, Any], ConvertIssue | None]:
    """
    Add undecoded text to the remarks, and report what was added.

    Parameters
    ----------
    tac : str
        Original TAC text.

    product : str
        Product code, such as ``METAR``.

    profile_l : str
        Emit profile in lower case. Only the US and Canadian profiles write remarks.

    ir : dict[str, Any]
        Values read from the TAC. This dictionary is not changed.

    Returns
    -------
    tuple[dict[str, Any], ConvertIssue | None]
        Values with the new remarks, and an issue. The issue is ``None`` when there is nothing to add.

    Examples
    --------
    >>> tac = "METAR KJFK 251451Z 18005KT 10SM FEW050 ZZZZ 22/12 A2992="
    >>> ir, issue = apply_propagate_residuals(tac=tac, product="METAR", profile_l="iwxxm_us", ir={})
    >>> ir["remarks_free_text"], issue.code
    ('ZZZZ', 'RESIDUALS_PROPAGATED_TO_REMARKS')
    """
    decoded = decode_tac(tac=tac, product=product)
    residuals = [residual.text.strip() for residual in decoded.residuals if residual.text.strip()]
    if not residuals:
        return ir, None
    if profile_l in _PROFILES_WITH_REMARKS:
        remarks = str(ir.get("remarks_free_text") or "")
        added = [text for text in residuals if text.upper() not in remarks.upper()]
        if not added:
            return ir, None
        ir = {**ir, "remarks_free_text": " ".join([remarks, *added]).strip(), "remarks_present": True}
        message = "Decode residual token text appended to remarks / humanReadableText: " + " ".join(added)
    else:
        message = (
            "propagate_residuals_to_remarks is enabled and decode residuals exist, "
            "but this profile has no XML remarks / humanReadableText target "
            "(no XML target on annex3); residuals remain diagnostic-only"
        )
    return ir, ConvertIssue(
        severity="info", code="RESIDUALS_PROPAGATED_TO_REMARKS", message=message, location="remarks"
    )


__all__ = ["apply_propagate_residuals", "resolve_propagate_residuals_to_remarks"]
