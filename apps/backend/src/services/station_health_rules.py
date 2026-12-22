"""Deterministic Annex 3 METAR / TAF rule checks for F39 Tier 1 (SH-030…052)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Final

_TEMP_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(M?\d{2})/(M?\d{2})\b",
)
_WIND_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(?P<ddd>VRB|\d{3})(?P<ff>\d{2,3})(?:G(?P<gg>\d{2,3}))?KT\b",
)
_VAR_DIR_RE: Final[re.Pattern[str]] = re.compile(r"\b(?P<a>\d{3})V(?P<b>\d{3})\b")
_VIS_RE: Final[re.Pattern[str]] = re.compile(r"\b(?P<vis>9999|\d{4})\b")
_QNH_RE: Final[re.Pattern[str]] = re.compile(r"\bQ(?P<qnh>\d{4})\b")
_ALT_RE: Final[re.Pattern[str]] = re.compile(r"\bA(?P<alt>\d{4})\b")
_WX_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(?:\+|-|VC)?(?:MI|PR|BC|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+\b"
)
_TAF_VALID_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(?P<fd>\d{2})(?P<fh>\d{2})/(?P<td>\d{2})(?P<th>\d{2})\b",
)


@dataclass(frozen=True, slots=True)
class RuleCheckResult:
    """
    Pass / fail for one deterministic rule.

    Attributes
    ----------
    rule_id : str
        Stable rule identifier (SH-03x / SH-05x).
    passed : bool
        Whether the report passed the rule.
    detail : str
        Short explanation.
    """

    rule_id: str
    passed: bool
    detail: str = ""


def _temp_c(token: str) -> int:
    """
    Parse an Annex 3 temperature token to Celsius.

    Parameters
    ----------
    token : str
        ``M05`` or ``15``.

    Returns
    -------
    int
        Temperature in °C.
    """
    if token.startswith("M"):
        return -int(token[1:])
    return int(token)


def _vis_on_annex3_grid(vis_m: int) -> bool:
    """
    Return whether visibility metres sit on the Annex 3 resolution grid.

    Parameters
    ----------
    vis_m : int
        Visibility in metres (9999 allowed).

    Returns
    -------
    bool
        True when on-grid.
    """
    if vis_m == 9999:
        return True
    if vis_m < 0 or vis_m > 9999:
        return False
    if vis_m < 800:
        return vis_m % 50 == 0
    if vis_m <= 5000:
        return vis_m % 100 == 0
    if vis_m <= 9000:
        return vis_m % 1000 == 0
    return vis_m == 9999


def _append_temp_dew_rule(text: str, results: list[RuleCheckResult]) -> None:
    """
    Append SH-030 dew ≤ air when a temperature group is present.

    Parameters
    ----------
    text : str
        Uppercased METAR TAC body.
    results : list[RuleCheckResult]
        Mutable result list to append into.
    """
    temp_m = _TEMP_RE.search(text)
    if not temp_m:
        return
    air = _temp_c(temp_m.group(1))
    dew = _temp_c(temp_m.group(2))
    results.append(
        RuleCheckResult(
            rule_id="SH-030",
            passed=dew <= air,
            detail=f"dew={dew} air={air}",
        )
    )


def _append_wind_gust_rules(text: str, results: list[RuleCheckResult]) -> None:
    """
    Append SH-031 gust and SH-036 variable-direction rules when present.

    Parameters
    ----------
    text : str
        Uppercased METAR TAC body.
    results : list[RuleCheckResult]
        Mutable result list to append into.
    """
    wind_m = _WIND_RE.search(text)
    if wind_m and wind_m.group("gg"):
        mean = int(wind_m.group("ff"))
        gust = int(wind_m.group("gg"))
        results.append(
            RuleCheckResult(
                rule_id="SH-031",
                passed=(gust - mean) >= 10,
                detail=f"gust={gust} mean={mean}",
            )
        )
    var_m = _VAR_DIR_RE.search(text)
    if not var_m:
        return
    a = int(var_m.group("a"))
    b = int(var_m.group("b"))
    delta = min(abs(b - a), 360 - abs(b - a))
    results.append(
        RuleCheckResult(
            rule_id="SH-036",
            passed=delta >= 60,
            detail=f"variation={delta}",
        )
    )


def _append_visibility_rules(text: str, results: list[RuleCheckResult]) -> None:
    """
    Append SH-032 / SH-035 visibility rules for metric (non-SM) reports.

    Parameters
    ----------
    text : str
        Uppercased METAR TAC body.
    results : list[RuleCheckResult]
        Mutable result list to append into.
    """
    if "SM" in text:
        return
    vis_m = _VIS_RE.search(text)
    if not vis_m:
        return
    vis = int(vis_m.group("vis"))
    results.append(
        RuleCheckResult(
            rule_id="SH-032",
            passed=_vis_on_annex3_grid(vis),
            detail=f"vis={vis}",
        )
    )
    has_wx = bool(_WX_RE.search(text)) or "CAVOK" in text
    if vis <= 5000 and vis != 9999:
        results.append(
            RuleCheckResult(
                rule_id="SH-035-vis-wx",
                passed=has_wx,
                detail="visibility ≤5000 m needs weather/obscuration or CAVOK",
            )
        )
    if re.search(r"\bBR\b", text):
        results.append(
            RuleCheckResult(
                rule_id="SH-035-br",
                passed=1000 <= vis <= 5000,
                detail=f"BR with vis={vis}",
            )
        )
    if re.search(r"\bFG\b", text):
        results.append(
            RuleCheckResult(
                rule_id="SH-035-fg",
                passed=vis < 1000,
                detail=f"FG with vis={vis}",
            )
        )


def _append_pressure_and_cavok_rules(text: str, results: list[RuleCheckResult]) -> None:
    """
    Append SH-033 QNH/altimeter and SH-034 CAVOK consistency rules.

    Parameters
    ----------
    text : str
        Uppercased METAR TAC body.
    results : list[RuleCheckResult]
        Mutable result list to append into.
    """
    qnh_m = _QNH_RE.search(text)
    if qnh_m:
        qnh = int(qnh_m.group("qnh"))
        results.append(
            RuleCheckResult(
                rule_id="SH-033",
                passed=850 <= qnh <= 1100,
                detail=f"QNH={qnh}",
            )
        )
    elif _ALT_RE.search(text):
        # Altimeter present; QNH range rule not applicable to Axxxx alone.
        results.append(RuleCheckResult(rule_id="SH-033", passed=True, detail="Axxxx present"))

    if "CAVOK" not in text:
        return
    # Flag incorrect CAVOK when low cloud / significant weather also present.
    bad = bool(
        re.search(
            r"\b(?:FEW|SCT|BKN|OVC)0(?:00|1\d{2}|2\d{2}|3\d{2}|4\d{2}|5(?:00|0[0-9]))\b",
            text,
        )
    )
    bad = bad or bool(_WX_RE.search(text.replace("CAVOK", " ")))
    results.append(
        RuleCheckResult(
            rule_id="SH-034",
            passed=not bad,
            detail="CAVOK must not coexist with low cloud or significant weather",
        )
    )


def check_metar_rules(tac_text: str) -> list[RuleCheckResult]:
    """
    Run METAR deterministic Annex 3 checks (SH-030…036).

    Parameters
    ----------
    tac_text : str
        Raw METAR / SPECI TAC body.

    Returns
    -------
    list[RuleCheckResult]
        One result per rule that can be evaluated from the text.
    """
    text = (tac_text or "").upper()
    results: list[RuleCheckResult] = []
    _append_temp_dew_rule(text, results)
    _append_wind_gust_rules(text, results)
    _append_visibility_rules(text, results)
    _append_pressure_and_cavok_rules(text, results)
    return results


def metar_rule_conformance_pass(tac_text: str) -> bool:
    """
    Return True when all evaluable METAR rules pass.

    Parameters
    ----------
    tac_text : str
        METAR TAC.

    Returns
    -------
    bool
        Conformance flag.
    """
    results = check_metar_rules(tac_text)
    if not results:
        return True
    return all(item.passed for item in results)


def check_taf_validity_hours(tac_text: str) -> RuleCheckResult:
    """
    Check TAF validity length ≤ 30 h (SH-050).

    Parameters
    ----------
    tac_text : str
        TAF TAC body.

    Returns
    -------
    RuleCheckResult
        Validity-length check.
    """
    text = (tac_text or "").upper()
    match = _TAF_VALID_RE.search(text)
    if not match:
        return RuleCheckResult(rule_id="SH-050", passed=True, detail="no validity group")
    fd, fh = int(match.group("fd")), int(match.group("fh"))
    td, th = int(match.group("td")), int(match.group("th"))
    start = fd * 24 + fh
    end = td * 24 + th
    if end < start:
        end += 31 * 24  # month wrap approximation for length only
    hours = end - start
    return RuleCheckResult(
        rule_id="SH-050",
        passed=hours <= 30,
        detail=f"validity_hours={hours}",
    )


def check_taf_amd_whole_hour(issue_minute: int, validity_start_minute: int) -> RuleCheckResult:
    """
    AMD validity must start at the whole hour preceding issue (SH-052).

    Parameters
    ----------
    issue_minute : int
        Issue minute of hour (0-59).
    validity_start_minute : int
        Validity start minute (must be 0 for whole hour).

    Returns
    -------
    RuleCheckResult
        AMD whole-hour check.
    """
    _ = issue_minute
    return RuleCheckResult(
        rule_id="SH-052",
        passed=validity_start_minute == 0,
        detail=f"validity_start_minute={validity_start_minute}",
    )


def check_taf_cnl(tac_text: str) -> RuleCheckResult:
    """
    CNL must appear with TAF AMD / cancel semantics when present (SH-052).

    Parameters
    ----------
    tac_text : str
        TAF TAC.

    Returns
    -------
    RuleCheckResult
        CNL handling check.
    """
    text = (tac_text or "").upper()
    if "CNL" not in text:
        return RuleCheckResult(rule_id="SH-052-cnl", passed=True, detail="no CNL")
    # Cancel must be an AMD (or explicit TAF … CNL).
    ok = "AMD" in text or text.strip().startswith("TAF")
    return RuleCheckResult(rule_id="SH-052-cnl", passed=ok, detail="CNL present")


def taf_rule_conformance_pass(tac_text: str) -> bool:
    """
    Return True when evaluable TAF structural rules pass.

    Parameters
    ----------
    tac_text : str
        TAF TAC.

    Returns
    -------
    bool
        Conformance flag.
    """
    checks = [check_taf_validity_hours(tac_text), check_taf_cnl(tac_text)]
    return all(item.passed for item in checks)


def overlapping_taf_flag(validity_ranges: list[tuple[int, int]]) -> RuleCheckResult:
    """
    Flag overlapping non-cancelled TAF validity windows (SH-051).

    Parameters
    ----------
    validity_ranges : list[tuple[int, int]]
        ``(start_epoch_hour, end_epoch_hour)`` pairs.

    Returns
    -------
    RuleCheckResult
        Single-valid-TAF check.
    """
    ordered = sorted(validity_ranges)
    for idx in range(1, len(ordered)):
        prev_end = ordered[idx - 1][1]
        cur_start = ordered[idx][0]
        if cur_start < prev_end:
            return RuleCheckResult(
                rule_id="SH-051",
                passed=False,
                detail=f"overlap at {cur_start}",
            )
    return RuleCheckResult(rule_id="SH-051", passed=True, detail="no overlap")


__all__ = [
    "RuleCheckResult",
    "check_metar_rules",
    "check_taf_amd_whole_hour",
    "check_taf_cnl",
    "check_taf_validity_hours",
    "metar_rule_conformance_pass",
    "overlapping_taf_flag",
    "taf_rule_conformance_pass",
]
