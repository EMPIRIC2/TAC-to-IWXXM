"""Write numbers with their units."""

from __future__ import annotations

from typing import Any

from tac2iwxxm.profiles.annex3.namespaces import NIL_NOT_OBS


def format_celsius(value: object) -> str:
    """
    Write a temperature with one decimal.

    Parameters
    ----------
    value : object
        Temperature in degrees Celsius.

    Returns
    -------
    str
        The number as text.

    Examples
    --------
    >>> format_celsius(-3)
    '-3.0'
    """
    return f"{float(str(value)):.1f}"


def format_hectopascals(value: object) -> str:
    """
    Write a pressure, without a decimal when it is a whole number.

    Parameters
    ----------
    value : object
        Pressure in hectopascals.

    Returns
    -------
    str
        The number as text.

    Examples
    --------
    >>> format_hectopascals(1013.0), format_hectopascals(1013.2)
    ('1013', '1013.2')
    """
    fval = float(str(value))
    if fval == int(fval):
        return str(int(fval))
    return str(fval)


def _fmt_speed(value: object, *, force_one_decimal: bool = False) -> str:
    """
    Internal helper ``_fmt_speed``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    force_one_decimal : bool, optional
        Argument ``force_one_decimal``.

    Returns
    -------
    str
        Return value.
    """
    fval = float(str(value))
    if force_one_decimal or fval != int(fval):
        return f"{fval:.1f}"
    return str(int(fval))


def speed_xml(wind: dict[str, Any], element: str, key: str, *, one_decimal: bool = False) -> str:
    """
    Write one wind speed and its operator.

    Parameters
    ----------
    wind : dict[str, Any]
        Observation or trend with the wind.
    element : str
        ``meanWindSpeed`` or ``windGustSpeed``.
    key : str
        ``speed`` or ``gust``.
    one_decimal : bool, optional
        Write a whole number with one decimal too.

    Returns
    -------
    str
        The elements, each after a line break, or an empty string.
    """
    if key == "speed" and wind.get("wind_speed_not_observable"):
        return f'\n          <iwxxm:{element} uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    metres = wind.get(f"wind_{key}_mps")
    value = metres if metres is not None else wind.get(f"wind_{key}_kt")
    if value is None:
        return ""
    uom = "[kn_i]" if metres is None else "m/s"
    text = _fmt_speed(value, force_one_decimal=one_decimal)
    above = f"\n          <iwxxm:{element}Operator>ABOVE</iwxxm:{element}Operator>"
    return (
        f'\n          <iwxxm:{element} uom="{uom}">{text}</iwxxm:{element}>'
        f"{above if wind.get(f'wind_{key}_above') else ''}"
    )


__all__ = ["format_celsius", "format_hectopascals", "speed_xml"]
