"""Plain language for a few remarks kept out of the international report."""

from __future__ import annotations

import re

_VIS_KM = re.compile(r"^VIS(?P<km>[1-9]\d?)KM$")
# Body token VCSH, or VCSH- followed by slash-separated compass sectors / ranges.
_VCSH_TOKEN = re.compile(r"^VCSH(?:-(?P<sectors>.+))?$")
# 16-point compass (WMO / ICAO sector labels used in Caribbean RMK VCSH-*).
_DIR_NAME = {
    "N": "North",
    "NNE": "North-northeast",
    "NE": "Northeast",
    "ENE": "East-northeast",
    "E": "East",
    "ESE": "East-southeast",
    "SE": "Southeast",
    "SSE": "South-southeast",
    "S": "South",
    "SSW": "South-southwest",
    "SW": "Southwest",
    "WSW": "West-southwest",
    "W": "West",
    "WNW": "West-northwest",
    "NW": "Northwest",
    "NNW": "North-northwest",
}
# Longest-first so WNW beats W, NNE beats N, etc.
_DIR_KEYS = tuple(sorted(_DIR_NAME.keys(), key=len, reverse=True))
_DIR_ALT = "|".join(_DIR_KEYS)
_DIR_ONE = re.compile(rf"^(?:{_DIR_ALT})$")
_DIR_RANGE = re.compile(rf"^(?P<a>{_DIR_ALT})-(?P<b>{_DIR_ALT})$")


def _format_sector(sector: str) -> str | None:
    """
    Render one compass sector or A-B range.

    Parameters
    ----------
    sector : str
        Uppercased piece after splitting on ``/``.

    Returns
    -------
    str | None
        Plain-language sector, or ``None`` when the piece is not a known compass.
    """
    if _DIR_ONE.fullmatch(sector):
        return _DIR_NAME[sector]
    range_match = _DIR_RANGE.fullmatch(sector)
    if range_match is None:
        return None
    left = _DIR_NAME[range_match.group("a")]
    right = _DIR_NAME[range_match.group("b")]
    return f"{left} to {right}"


def _format_vcsh_sectors(raw: str) -> str | None:
    """
    Format slash-separated VCSH direction sectors.

    Parameters
    ----------
    raw : str
        Text after ``VCSH-`` (may contain ``/`` and ``-`` ranges).

    Returns
    -------
    str | None
        Comma-separated plain directions, or ``None`` when any piece is unknown.
    """
    pieces = [piece for piece in raw.split("/") if piece]
    if not pieces:
        return None
    rendered: list[str] = []
    for piece in pieces:
        label = _format_sector(piece)
        if label is None:
            return None
        rendered.append(label)
    return ", ".join(rendered)


def explain_remark_plain(token: str) -> str | None:
    """
    Explain vicinity showers or a visibility of 1 to 99 kilometres.

    Parameters
    ----------
    token : str
        One uppercased group from after ``RMK``.

    Returns
    -------
    str | None
        Plain language, or ``None`` when this helper does not know the token.

    Examples
    --------
    >>> explain_remark_plain("VCSH")
    'Showers in the vicinity'
    >>> explain_remark_plain("VCSH-N")
    'Showers in the vicinity, North'
    >>> explain_remark_plain("VCSH-NE/E/SE/WNW")
    'Showers in the vicinity, Northeast, East, Southeast, West-northwest'
    >>> explain_remark_plain("VCSH-SE/W-NW")
    'Showers in the vicinity, Southeast, West to Northwest'
    >>> explain_remark_plain("VIS1KM")
    'Visibility 1 kilometre'
    >>> explain_remark_plain("VIS16KM")
    'Visibility 16 kilometres'
    >>> explain_remark_plain("VIS100KM") is None
    True
    """
    vcsh = _VCSH_TOKEN.fullmatch(token)
    if vcsh is not None:
        sectors = vcsh.group("sectors")
        if not sectors:
            return "Showers in the vicinity"
        formatted = _format_vcsh_sectors(sectors)
        if formatted is None:
            return None
        return f"Showers in the vicinity, {formatted}"
    match = _VIS_KM.fullmatch(token)
    if match is None:
        return None
    kilometres = int(match["km"])
    if kilometres == 1:
        return "Visibility 1 kilometre"
    return f"Visibility {kilometres} kilometres"
