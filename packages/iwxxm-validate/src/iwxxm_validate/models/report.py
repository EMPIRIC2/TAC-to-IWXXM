"""msgspec validation report models ()."""

from __future__ import annotations

import msgspec


class Issue(msgspec.Struct, frozen=True):
    """
    Single validation finding.

    Parameters
    ----------
    severity : str
        ``error``, ``warning``, or ``info``.
    code : str
        Machine-readable issue code (e.g. ``XML_SYNTAX_ERROR``).
    message : str
        Human-readable description.
    layer : str
        Validation layer (``xsd``, ``schematron``, ``wellformed``).
    location : str or None, optional
        Document location hint. By default ``None``.
    start : int or None, optional
        Inclusive character or document offset. By default ``None``.
    end : int or None, optional
        Exclusive character or document offset. By default ``None``.
    """

    severity: str
    code: str
    message: str
    layer: str
    location: str | None = None
    start: int | None = None
    end: int | None = None


class ValidationReport(msgspec.Struct, frozen=True):
    """
    Aggregate result of ``validate()``.

    Parameters
    ----------
    ok : bool
        ``True`` when no blocking (error-severity) issues remain.
    iwxxm_version : str
        Requested IWXXM release line.
    profile : str
        ``annex3``, the one ICAO baseline.
    issues : list[Issue]
        Ordered list of findings (may include non-blocking warnings).
    """

    ok: bool
    iwxxm_version: str
    profile: str
    issues: list[Issue]


__all__ = ["Issue", "ValidationReport"]
