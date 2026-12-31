"""Read plain values from parsed YAML."""

from __future__ import annotations

from typing import Any, cast


def text_value(value: object) -> str | None:
    """
    Return a text without outer spaces, or None when the value is not text.

    Parameters
    ----------
    value : object
        Value from a YAML file.

    Returns
    -------
    str | None
        The text, or None.

    Examples
    --------
    >>> text_value(" taf "), text_value(3)
    ('taf', None)
    """
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def mapping_value(value: object) -> dict[str, Any]:
    """
    Return a mapping with text keys, or an empty one when the value is not a mapping.

    Parameters
    ----------
    value : object
        Value from a YAML file.

    Returns
    -------
    dict[str, Any]
        The mapping.

    Examples
    --------
    >>> mapping_value({1: "a"}), mapping_value("a")
    ({'1': 'a'}, {})
    """
    if not isinstance(value, dict):
        return {}
    mapped: dict[str, Any] = {}
    for key, item in cast(dict[object, object], value).items():
        mapped[str(key)] = item
    return mapped


def list_value(value: object) -> list[object]:
    """
    Return a list, or an empty one when the value is not a list.

    Parameters
    ----------
    value : object
        Value from a YAML file.

    Returns
    -------
    list[object]
        The list.

    Examples
    --------
    >>> list_value([1]), list_value("a")
    ([1], [])
    """
    if not isinstance(value, list):
        return []
    return list(cast(list[object], value))


__all__ = ["list_value", "mapping_value", "text_value"]
