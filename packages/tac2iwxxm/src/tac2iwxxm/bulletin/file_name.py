"""Make the file name of an IWXXM bulletin."""

from __future__ import annotations

from datetime import UTC, datetime

from tac2iwxxm.models import AhlParts


def iwxxm_filename(
    parts: AhlParts,
    *,
    issued_at: datetime,
    gzip: bool = False,
    fractional: str | None = None,
) -> str:
    """
    Build an IWXXM AMHS / FTBP filename using the **IWXXM** ``T1T2``.

    Parameters
    ----------
    parts : AhlParts
        AHL parts (must include ``iwxxm_tt``).

    issued_at : datetime
        UTC (or aware) issue timestamp for the ``_C_CCCC_yyyyMMddhhmmss`` segment.

    gzip : bool, optional
        When ``True``, append ``.gz``.

    fractional : str | None, optional
        Optional fractional-second / sequence suffix ``ffffff``.

    Returns
    -------
    str
        ``A_…xml`` or ``A_…xml.gz``.
    """
    ts = issued_at.astimezone(UTC).strftime("%Y%m%d%H%M%S")
    bbb = (parts.bbb or "").strip().upper()
    head = f"A_{parts.iwxxm_tt}{parts.aa}{parts.ii}{parts.cccc}{parts.yygggg}{bbb}"
    mid = f"_C_{parts.cccc}_{ts}"
    if fractional:
        mid = f"{mid}_{fractional}"
    suffix = ".xml.gz" if gzip else ".xml"
    return f"{head}{mid}{suffix}"


__all__ = ["iwxxm_filename"]
