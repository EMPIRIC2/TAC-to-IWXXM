"""Split a report into tokens and find where a token is."""

from __future__ import annotations

import re

from tac_validate.product_checks.patterns import ICAO


def body_span(tac: str) -> tuple[int, int, str]:
    r"""Return the start, the end and the text of a report without the space around it.

    Examples
    --------
    >>> body_span('  METAR KJFK=\n')
    (2, 13, 'METAR KJFK=')
    """
    stripped = tac.strip()
    if not stripped:
        return 0, len(tac), ""
    leading = len(tac) - len(tac.lstrip())
    return leading, leading + len(stripped), stripped


def report_tokens(tac: str) -> tuple[int, int, str, list[str]]:
    """Return the start, the end, the text in capitals without the final ``=``, and the tokens of a report.

    Examples
    --------
    >>> report_tokens('metar kjfk 121255z=')
    (0, 19, 'METAR KJFK 121255Z', ['METAR', 'KJFK', '121255Z'])
    """
    start, end, body = body_span(tac)
    upper = body.upper()
    core = upper[:-1] if upper.endswith("=") else upper
    tokens = core.replace("=", " ").split()
    return start, end, core, tokens


def first_icao(tokens: list[str], skip: frozenset[str]) -> str | None:
    """Return the first token that looks like a station, or None.

    Examples
    --------
    >>> first_icao(['METAR', 'KJFK', '121255Z'], frozenset({'METAR'}))
    'KJFK'
    """
    for tok in tokens:
        if tok in skip:
            continue
        if ICAO.fullmatch(tok) and tok not in {"KT", "MPS", "SM"}:
            return tok
    return None


def first_icao_index(tokens: list[str], skip: frozenset[str]) -> int | None:
    """Return the place of the first token that looks like a station, or None.

    Examples
    --------
    >>> first_icao_index(['METAR', 'KJFK', '121255Z'], frozenset({'METAR'}))
    1
    """
    for i, tok in enumerate(tokens):
        if tok in skip:
            continue
        if ICAO.fullmatch(tok) and tok not in {"KT", "MPS", "SM"}:
            return i
    return None


def token_index(tokens: list[str], matcher: re.Pattern[str]) -> int | None:
    """Return the place of the first token that is a full match of the pattern, or None.

    Examples
    --------
    >>> import re
    >>> token_index(['METAR', 'KJFK'], re.compile('K[A-Z]{3}'))
    1
    """
    for i, tok in enumerate(tokens):
        if matcher.fullmatch(tok):
            return i
    return None


def token_span_in_core(core: str, token: str, body_start: int) -> tuple[int, int] | None:
    """Return where the token starts and ends in the report, or None when it is not there.

    Examples
    --------
    >>> token_span_in_core('METAR KJFK', 'KJFK', 2)
    (8, 12)
    """
    match = re.search(r"\b" + re.escape(token) + r"\b", core)
    if not match:
        return None
    return body_start + match.start(), body_start + match.end()
