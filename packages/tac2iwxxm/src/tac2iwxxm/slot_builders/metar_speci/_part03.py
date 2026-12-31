"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def fold_observation_case(tac: str) -> str:
    """
    Uppercase each METAR, SPECI, LWIS, or SAWR span.

    A span runs from the keyword through the next ``=``, or stops before a
    following TAF, SIGMET, AIRMET, or advisory. Those other products stay as
    written.

    Parameters
    ----------
    tac : str
        TAC text that may mix an observation with another product.

    Returns
    -------
    str
        Text with observation spans in capitals.
    """
    if not tac:
        return tac
    parts: list[str] = []
    cursor = 0
    for match in _OBS_KEYWORD.finditer(tac):
        start = match.start()
        rest_from = match.end()
        end = len(tac)
        equals_at = tac.find("=", rest_from)
        if equals_at != -1:
            end = equals_at + 1
        other = _OTHER_PRODUCT.search(tac, rest_from)
        if other is not None and other.start() < end:
            end = other.start()
        next_obs = _OBS_KEYWORD.search(tac, rest_from)
        if next_obs is not None and next_obs.start() < end:
            end = next_obs.start()
        parts.append(tac[cursor:start])
        parts.append(tac[start:end].upper())
        cursor = end
    parts.append(tac[cursor:])
    return "".join(parts)
