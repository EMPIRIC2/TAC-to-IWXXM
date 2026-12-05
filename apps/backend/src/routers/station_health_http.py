"""HTTP mapping helpers for station health responses (F39)."""

from __future__ import annotations

from typing import cast

from src.schemas.station_health import (
    StationCentennialMetricModel,
    StationProductGradeModel,
    StationTier1DimensionModel,
)


def _count_map(raw: object) -> dict[str, int]:
    """
    Coerce a count map payload to ``dict[str, int]``.

    Parameters
    ----------
    args
        See function signature.

    Returns
    -------
    object
        Return value.
    """
    if not isinstance(raw, dict):
        return {}
    return {_as_str(key): _as_int(value) for key, value in cast(dict[object, object], raw).items()}


def _centennial_models(raw: object) -> list[StationCentennialMetricModel]:
    """
    Map Centennial metric rows.

    Parameters
    ----------
    args
        See function signature.

    Returns
    -------
    object
        Return value.
    """
    if not isinstance(raw, list):
        return []
    out: list[StationCentennialMetricModel] = []
    for entry in cast(list[object], raw):
        if not isinstance(entry, dict):
            continue
        item = cast(dict[str, object], entry)
        score_raw = item.get("score")
        score: float | None = None if score_raw is None else _as_float(score_raw)
        out.append(
            StationCentennialMetricModel(
                id=_as_str(item.get("id")),
                label=_as_str(item.get("label")),
                status=_as_str(item.get("status"), "insufficient_data"),
                score=score,
                detail=_as_str(item.get("detail")),
            )
        )
    return out


def _tier1_models(raw: object) -> list[StationTier1DimensionModel]:
    """
    Map Tier 1 dimension rows.

    Parameters
    ----------
    raw : object
        List of dimension dicts.

    Returns
    -------
    list[StationTier1DimensionModel]
        Typed dimension models.
    """
    if not isinstance(raw, list):
        return []
    out: list[StationTier1DimensionModel] = []
    for entry in cast(list[object], raw):
        if not isinstance(entry, dict):
            continue
        item = cast(dict[str, object], entry)
        score_raw = item.get("score_pct")
        score: float | None = None if score_raw is None else _as_float(score_raw)
        commit_raw = item.get("schematron_commit")
        commit = None if commit_raw is None or commit_raw == "" else _as_str(commit_raw)
        out.append(
            StationTier1DimensionModel(
                id=_as_str(item.get("id")),
                label=_as_str(item.get("label")),
                score_pct=score,
                band=_as_str(item.get("band"), "n/a"),
                numerator=_as_int(item.get("numerator")),
                denominator=_as_int(item.get("denominator")),
                source=_as_str(item.get("source")),
                notes=_as_str(item.get("notes")),
                schematron_commit=commit,
            )
        )
    return out


def _tier2_map(raw: object) -> dict[str, object]:
    """
    Coerce Tier 2 count payload.

    Parameters
    ----------
    raw : object
        Mapping or other.

    Returns
    -------
    dict[str, object]
        Tier 2 counts.
    """
    if not isinstance(raw, dict):
        return {}
    return {str(key): value for key, value in cast(dict[object, object], raw).items()}




def _as_str(value: object, default: str = "") -> str:
    """
    Coerce an object to ``str``.

    Parameters
    ----------
    value : object
        Argument ``value``.
    default : object
        Argument ``default``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _as_str("x")
    'x'
    """
    if value is None:
        return default
    return str(value)


def _as_float(value: object, default: float = 0.0) -> float:
    """
    Coerce an object to ``float``.

    Parameters
    ----------
    value : object
        Argument ``value``.
    default : object
        Argument ``default``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _as_float(1.5)
    1.5
    """
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return default
    return default


def _as_int(value: object, default: int = 0) -> int:
    """
    Coerce an object to ``int``.

    Parameters
    ----------
    value : object
        Argument ``value``.
    default : object
        Argument ``default``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _as_int(3)
    3
    """
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value)
    if isinstance(value, str):
        try:
            return int(value)
        except ValueError:
            return default
    return default


def _as_optional_str(value: object) -> str | None:
    """
    Coerce an object to ``str | None``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _as_optional_str(None) is None
    True
    """
    if value is None:
        return None
    return str(value)


def _product_dict(value: object) -> dict[str, object] | None:
    """
    Narrow one product payload to ``dict[str, object]``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _product_dict({"product": "METAR"})["product"]
    'METAR'
    """
    if not isinstance(value, dict):
        return None
    return cast(dict[str, object], value)


def _product_models(
    raw_products: list[dict[str, object]],
) -> list[StationProductGradeModel]:
    """
    Internal helper ``_product_models``.

    Parameters
    ----------
    raw_products : object
        Argument ``raw_products``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _product_models([])
    []
    """
    return [
        StationProductGradeModel(
            product=_as_str(item.get("product")),
            grade=_as_str(item.get("grade")),
            overall_score=_as_float(item.get("overall_score")),
            availability_score=_as_float(item.get("availability_score")),
            actual_count=_as_int(item.get("actual_count")),
            expected_count=_as_int(item.get("expected_count")),
            solidus_rate=_as_float(item.get("solidus_rate")),
            missing_digit_rate=_as_float(item.get("missing_digit_rate")),
            lint_severity_score=_as_float(item.get("lint_severity_score"), 100.0),
            lint_error_count=_as_int(item.get("lint_error_count")),
        )
        for item in raw_products
    ]


def _products_from_raw(raw: object) -> list[dict[str, object]]:
    """
    Collect product dicts from a list-shaped payload.

    Parameters
    ----------
    raw : object
        Argument ``raw``.

    Returns
    -------
    object
        Return value.

    Examples
    --------
    >>> _products_from_raw([{"product": "METAR"}])[0]["product"]
    'METAR'
    """
    if not isinstance(raw, list):
        return []
    products: list[dict[str, object]] = []
    for entry in cast(list[object], raw):
        product = _product_dict(entry)
        if product is not None:
            products.append(product)
    return products



__all__ = [
    "_as_float",
    "_as_int",
    "_as_optional_str",
    "_as_str",
    "_centennial_models",
    "_count_map",
    "_product_dict",
    "_product_models",
    "_products_from_raw",
    "_tier1_models",
    "_tier2_map",
]
