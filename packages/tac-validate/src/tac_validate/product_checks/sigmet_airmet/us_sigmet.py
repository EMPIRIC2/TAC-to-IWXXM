"""Checks for the SIGMET forms of the United States: convective and domestic."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import SIGMET_TC_TOKEN, SIGMET_VA_TOKEN, VALID_PERIOD

CONVECTIVE_SIGMET_BULLETIN = re.compile(r"\bCONVECTIVE\s+SIGMET\b")
_CONVECTIVE_VALID_UNTIL = re.compile(r"\bVALID\s+UNTIL\s+\d{4,6}Z\b")
# NWS WST developing qualifier token; canonical hazard lead-in is ``DVLPG AREA``.
_CONVECTIVE_DVLPG = re.compile(r"\bDVLPG\b")
# Valid FMH/NWS developing-area form after the closed FROM ring.
_CONVECTIVE_DVLPG_AREA_OK = re.compile(r"\bDVLPG\s+AREA\b")
# US domestic non-convective WS: VALID UNTIL may omit trailing Z (FMH / WSUS form).
_US_DOMESTIC_WS_VALID_UNTIL = re.compile(r"\bVALID\s+UNTIL\s+\d{4,6}Z?\b")
_WSUS_TTAAII = re.compile(r"\bWSUS\d{2}\b")
_US_DOMESTIC_WS_SERIES = re.compile(
    r"\bSIGMET\s+(?:ALPHA|ALFA|BRAVO|CHARLIE|DELTA|ECHO|FOXTROT|GOLF|HOTEL|"
    r"INDIA|JULIET|JULIETT|KILO|LIMA|MIKE|NOVEMBER|OSCAR|PAPA|QUEBEC|ROMEO|"
    r"SIERRA|TANGO|UNIFORM|VICTOR|WHISKEY|XRAY|X-RAY|YANKEE|ZULU)\s+\d+\b"
)


def is_us_domestic_ws_sigmet(upper: str) -> bool:
    """Return True for US NWS non-convective WS SIGMET domestic shape.

    Parameters
    ----------
    upper : str
        Uppercased SIGMET body.

    Returns
    -------
    bool
        True when WSUS and/or phonetic series plus ``VALID UNTIL`` are present
        and the bulletin is not convective.

    Examples
    --------
    >>> is_us_domestic_ws_sigmet('SIGMET YANKEE 1 VALID UNTIL 010208')
    True
    """
    if CONVECTIVE_SIGMET_BULLETIN.search(upper):
        return False
    # International A6 VALID ddhhmm/ddhhmm (incl. TC/VA phonetic series) stays
    # on the Annex 3 path — do not treat as US domestic WS.
    if VALID_PERIOD.search(upper):
        return False
    if SIGMET_TC_TOKEN.search(upper) or SIGMET_VA_TOKEN.search(upper):
        return False
    # Shape detect without requiring VALID UNTIL — missing time is checked below
    # (same pattern as convective SIGMET).
    return bool(_WSUS_TTAAII.search(upper) or _US_DOMESTIC_WS_SERIES.search(upper))


def check_convective_sigmet(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check a US convective SIGMET.

    Parameters
    ----------
    start : int
        Body start offset.
    end : int
        Body end offset.
    upper : str
        Uppercased SIGMET body.

    Returns
    -------
    list[Issue]
        Findings for missing ``VALID UNTIL`` and/or a misplaced or incomplete
        ``DVLPG`` developing qualifier. Canonical ``DVLPG AREA`` after the FROM
        ring is accepted. International FIR and OBS rules do not apply to this
        form.

    Examples
    --------
    >>> [issue.code for issue in check_convective_sigmet(start=0, end=20, upper='CONVECTIVE SIGMET 1E')]
    ['MISSING_VALID']
    """
    issues: list[Issue] = []
    if not _CONVECTIVE_VALID_UNTIL.search(upper):
        issues.append(
            build_issue(
                "MISSING_VALID",
                "CONVECTIVE SIGMET missing VALID UNTIL time",
                start=start,
                end=end,
                location="valid",
            )
        )
    # Accept canonical NWS ``DVLPG AREA`` hazard lead-in; flag other DVLPG uses
    # (FROM-ring abuse, incomplete qualifier without AREA).
    for dvlpg in _CONVECTIVE_DVLPG.finditer(upper):
        if _CONVECTIVE_DVLPG_AREA_OK.match(upper, dvlpg.start()) is not None:
            continue
        issues.append(
            build_issue(
                "DVLPG_AREA_QUALIFIER",
                "Convective SIGMET has a misplaced or incomplete DVLPG "
                "(developing) qualifier. Use DVLPG AREA after the FROM ring; "
                "DVLPG is a hazard qualifier, not a VOR offset.",
                start=start + dvlpg.start(),
                end=start + dvlpg.end(),
                location="geometry",
            )
        )
    return issues


def check_us_domestic_ws_sigmet(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check a US domestic non-convective WS SIGMET.

    Parameters
    ----------
    start : int
        Body start offset.
    end : int
        Body end offset.
    upper : str
        Uppercased SIGMET body.

    Returns
    -------
    list[Issue]
        Empty when ``VALID UNTIL`` is present. Skips international FIR/OBS gates.

    Examples
    --------
    >>> [issue.code for issue in check_us_domestic_ws_sigmet(start=0, end=15, upper='SIGMET YANKEE 1')]
    ['MISSING_VALID']
    """
    if _US_DOMESTIC_WS_VALID_UNTIL.search(upper):
        return []
    return [
        build_issue(
            "MISSING_VALID",
            "US WS SIGMET missing VALID UNTIL time",
            start=start,
            end=end,
            location="valid",
        )
    ]
