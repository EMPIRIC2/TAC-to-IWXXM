"""Product rules - tca."""

# pyright: reportUndefinedVariable=false, reportUnknownMemberType=false, reportUnknownVariableType=false, reportUnknownArgumentType=false, reportPrivateUsage=false, reportWildcardImportFromLibrary=false, reportUnusedFunction=false

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_rules_pkg._common import *


def _check_tca(tac: str) -> list[Issue]:
    """
    Internal helper ``_check_tca``.

    Parameters
    ----------
    tac : object
        Argument ``tac``.

    Returns
    -------
    object
        Return value.
    """
    # ruff: noqa: F403, F405
    start, end, body = _body_span(tac)
    issues: list[Issue] = []
    if not _DTG_LINE.search(body):
        issues.append(
            _issue(
                "MISSING_DTG",
                "TCA missing DTG: template field - A2-2",
                start=start,
                end=end,
                location="dtg",
            )
        )
    if not _MAX_WIND_LINE.search(body):
        issues.append(
            _issue(
                "MISSING_MAX_WIND",
                "TCA missing MAX WIND: template field - A2-2",
                start=start,
                end=end,
                location="max_wind",
            )
        )
    # F27 theme T1 - exceptional cyclone / CB / remarks / next-msg cues (#737).
    tc_m = _TC_LINE.search(body)
    if not tc_m:
        issues.append(
            _issue(
                "MISSING_TC",
                "TCA missing TC: template field - A2-2",
                start=start,
                end=end,
                location="tropical_cyclone",
            )
        )
    else:
        tc_val = tc_m.group(1).strip().upper()
        t_start, t_end = tc_m.start(1), tc_m.end(1)
        if not tc_val:
            issues.append(
                _issue(
                    "MISSING_TC",
                    "TCA missing TC: template field - A2-2",
                    start=tc_m.start(),
                    end=tc_m.end(),
                    location="tropical_cyclone",
                )
            )
        elif tc_val.split()[0] == "UNNAMED":
            issues.append(
                _issue(
                    "TCA_CYCLONE_UNNAMED",
                    "TCA TC UNNAMED - exceptional name allowed",
                    start=t_start,
                    end=t_end,
                    location="tropical_cyclone",
                )
            )
    cb_m = _CB_LINE.search(body)
    if cb_m:
        cb_val = cb_m.group(1).strip().rstrip("=").upper()
        if cb_val == "NIL":
            issues.append(
                _issue(
                    "TCA_CB_NIL",
                    "TCA CB NIL - CB missing",
                    start=cb_m.start(1),
                    end=cb_m.end(1),
                    location="cb",
                )
            )
    rmk_m = _RMK_LINE.search(body)
    if rmk_m:
        rmk_val = rmk_m.group(1).strip().rstrip("=").upper()
        if rmk_val == "NIL":
            issues.append(
                _issue(
                    "TCA_RMK_NIL",
                    "TCA RMK NIL - remarks inapplicable",
                    start=rmk_m.start(1),
                    end=rmk_m.end(1),
                    location="remarks",
                )
            )
    nxt_m = _NXT_MSG_LINE.search(body)
    if nxt_m and "NO MSG EXP" in nxt_m.group(1).upper():
        issues.append(
            _issue(
                "TCA_NO_MSG_EXP",
                "TCA NXT MSG NO MSG EXP - next time inapplicable",
                start=nxt_m.start(1),
                end=nxt_m.end(1),
                location="next_advisory",
            )
        )
    return issues
