"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _celsius(token: str) -> int:
    """
    Internal helper ``_celsius``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    int
        Return value.
    """
    if token.startswith("M"):
        return -int(token[1:])
    return int(token)


def _inhg_to_hpa(alt_token: str) -> float:
    """
    Internal helper ``_inhg_to_hpa``.

    Parameters
    ----------
    alt_token : str
        Argument ``alt_token``.

    Returns
    -------
    float
        Return value.
    """
    inhg = int(alt_token) / 100.0
    return round(inhg * 33.8639, 1)


def _slp_code_to_hpa(code: int) -> float:
    """
    Internal helper ``_slp_code_to_hpa``.

    Parameters
    ----------
    code : int
        Argument ``code``.

    Returns
    -------
    float
        Return value.
    """
    if code < 500:
        return 1000.0 + code / 10.0
    return 900.0 + code / 10.0


def _tenths_celsius(sign: str, digits: str) -> float:
    """
    Internal helper ``_tenths_celsius``.

    Parameters
    ----------
    sign : str
        Argument ``sign``.

    digits : str
        Argument ``digits``.

    Returns
    -------
    float
        Return value.
    """
    value = int(digits) / 10.0
    return -value if sign == "1" else value


def _lightning_type_code(raw: str) -> str | None:
    """
    Internal helper ``_lightning_type_code``.

    Parameters
    ----------
    raw : str
        Argument ``raw``.

    Returns
    -------
    str | None
        Return value.
    """
    if not raw:
        return None
    parts: list[str] = []
    i = 0
    while i < len(raw):
        if raw.startswith("IC", i):
            parts.append("IC")
            i += 2
        elif raw.startswith("CC", i):
            parts.append("CC")
            i += 2
        elif raw.startswith("CG", i):
            parts.append("CG")
            i += 2
        else:
            return None
    uniq = frozenset(parts)
    if uniq == frozenset({"IC", "CC", "CG"}):
        return "CCCGIC"
    if uniq == frozenset({"IC", "CG"}):
        return "ICCG"
    if uniq == frozenset({"CC", "CG"}):
        return "CCCG"
    if uniq == frozenset({"IC", "CC"}):
        return "ICCC"
    if len(uniq) == 1:
        return next(iter(uniq))
    return "".join(parts)  # pragma: no cover


def _lightning_sector(sector_tok: str | None) -> dict[str, Any] | None:
    """
    Internal helper ``_lightning_sector``.

    Parameters
    ----------
    sector_tok : str | None
        Argument ``sector_tok``.

    Returns
    -------
    dict[str, Any] | None
        Return value.
    """
    if not sector_tok:
        return None
    if sector_tok == "ALQDS":
        return {"in_all_quadrants": True}
    dirs = sector_tok.split("-")
    if any(d not in _LTG_COMPASS_DEG for d in dirs):
        return None
    first = _LTG_COMPASS_DEG[dirs[0]]
    last = _LTG_COMPASS_DEG[dirs[-1]]
    return {
        "in_all_quadrants": False,
        "ccw_deg": (first - 22.5) % 360.0,
        "cw_deg": (last + 22.5) % 360.0,
    }


def _parse_lightning_remark(remarks: str) -> dict[str, Any] | None:
    """
    Internal helper ``_parse_lightning_remark``.

    Parameters
    ----------
    remarks : str
        Argument ``remarks``.

    Returns
    -------
    dict[str, Any] | None
        Return value.
    """
    m = _LTG_REMARK.search(remarks)
    if m is None:
        return None
    entry: dict[str, Any] = {}
    freq = m.group("freq")
    if freq:
        entry["frequency_href"] = _FREQ_HREF.format(code=_LTG_FREQ_CODES[freq])
    type_code = _lightning_type_code(m.group("type") or "")
    if type_code:
        entry["type_href"] = _TYPE_HREF.format(code=type_code)
    dist = m.group("dist")
    if dist:
        entry["qualitative_distance_href"] = _DIST_HREF.format(code=_LTG_DIST_CODES[dist])
    sector = _lightning_sector(m.group("sector"))
    if sector is not None:
        entry["sector"] = sector
    return entry or None


def _frac_to_inches(frac: str) -> float:
    """
    Internal helper ``_frac_to_inches``.

    Parameters
    ----------
    frac : str
        Argument ``frac``.

    Returns
    -------
    float
        Return value.
    """
    num_s, den_s = frac.split("/", 1)
    return int(num_s) / float(int(den_s))


def _parse_sm_fraction(token: str) -> float:
    """
    Internal helper ``_parse_sm_fraction``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    float
        Return value.
    """
    parts = token.split()
    if len(parts) == 2 and "/" in parts[1]:
        return float(int(parts[0])) + _frac_to_inches(parts[1])
    if len(parts) == 1 and "/" in parts[0]:
        return _frac_to_inches(parts[0])
    return float(int(parts[0]))


def parse_statute_mile_fraction(token: str) -> float:
    """
    Parse a statute-mile token with the existing fraction parser.

    Parameters
    ----------
    token : str
        Miles without the ``SM`` suffix. ``1 1/2`` is one and a half.

    Returns
    -------
    float
        Statute miles.

    Examples
    --------
    >>> parse_statute_mile_fraction("1 1/2")
    1.5
    >>> parse_statute_mile_fraction("10")
    10.0
    """
    return _parse_sm_fraction(token)


def _sm_float_to_m(sm: float) -> int:
    """
    Internal helper ``_sm_float_to_m``.

    Parameters
    ----------
    sm : float
        Argument ``sm``.

    Returns
    -------
    int
        Return value.
    """
    return round(sm * 1609.344)
