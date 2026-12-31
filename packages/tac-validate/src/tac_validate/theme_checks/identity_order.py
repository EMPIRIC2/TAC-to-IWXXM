"""Theme R1 of METAR and SPECI: station, time and the order of the first groups."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import METAR_SPECI_SKIP, OBS_TIME, WIND
from tac_validate.product_checks.tokens import first_icao, first_icao_index, report_tokens, token_index

R1_CODES = frozenset({"MISSING_CCCC", "MISSING_OBS_TIME", "ODD_FIELD_ORDER"})


def _check_metar_speci_field_order(
    tokens: list[str],
    *,
    product: str,
    start: int,
    end: int,
) -> Issue | None:
    """Return an issue when station, time and wind are not in this order, else None."""
    cccc_i = first_icao_index(tokens, METAR_SPECI_SKIP)
    time_i = token_index(tokens, OBS_TIME)
    wind_i = token_index(tokens, WIND)
    present = [(i, name) for i, name in ((cccc_i, "CCCC"), (time_i, "time"), (wind_i, "wind")) if i is not None]
    if len(present) < 2:
        return None
    indices = [i for i, _ in present]
    if indices == sorted(indices):
        return None
    return build_issue(
        "ODD_FIELD_ORDER",
        f"{product} groups out of A3-2 order (CCCC → ddhhmmZ → wind) - research R1",
        start=start,
        end=end,
        location="order",
    )


def r1_identity_order(tac_text: str, product: str) -> list[Issue]:
    """Check the station, the observation time and the order of the first groups.

    Examples
    --------
    >>> [issue.code for issue in r1_identity_order('METAR 121255Z=', 'METAR')]
    ['MISSING_CCCC']
    """
    start, end, core, tokens = report_tokens(tac_text)
    issues: list[Issue] = []
    if first_icao(tokens, METAR_SPECI_SKIP) is None:
        issues.append(
            build_issue(
                "MISSING_CCCC",
                f"{product} missing ICAO location (CCCC) - A3-2 #2",
                start=start,
                end=end,
                location="station",
            )
        )
    if not OBS_TIME.search(core):
        issues.append(
            build_issue(
                "MISSING_OBS_TIME",
                f"{product} missing observation time ddhhmmZ - A3-2 #3",
                start=start,
                end=end,
                location="time",
            )
        )
    order_issue = _check_metar_speci_field_order(tokens, product=product, start=start, end=end)
    if order_issue is not None:
        issues.append(order_issue)
    return issues


def hatch_r1(tac_text: str, product: str) -> list[Issue]:
    """Run the whole theme from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_r1('METAR KJFK=', 'METAR')]
    ['MISSING_OBS_TIME']
    """
    return r1_identity_order(tac_text, product)


def hatch_r1_order(tac_text: str, product: str) -> list[Issue]:
    """Check only the order of the groups; the pack checks station and time by pattern.

    Examples
    --------
    >>> [issue.code for issue in hatch_r1_order('METAR 121255Z KJFK=', 'METAR')]
    ['ODD_FIELD_ORDER']
    """
    start, end, _core, tokens = report_tokens(tac_text)
    order_issue = _check_metar_speci_field_order(tokens, product=product, start=start, end=end)
    return [order_issue] if order_issue is not None else []
