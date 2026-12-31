"""Native Rust engine issue wire shape and conversion helpers."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any, TypedDict

from iwxxm_validate.models.report import Issue


class RustIssueDict(TypedDict, total=False):
    """
    One finding dict returned by ``_rust.validate_document``.

    Wire keys match the PyO3 ``ValidationIssue`` fields exported as dicts.
    """

    severity: str
    code: str
    message: str
    layer: str
    location: str | None


def issue_from_rust_mapping(
    item: Mapping[str, Any] | RustIssueDict,
    *,
    default_layer: str = "xsd",
) -> Issue:
    """
    Convert one Rust issue mapping into an :class:`Issue`.

    Parameters
    ----------
    item : Mapping[str, Any] or RustIssueDict
        Raw finding from the native engine.
    default_layer : str, optional
        Layer when ``item`` omits ``layer``. By default ``'xsd'``.


    Returns
    -------
    Issue
        Package report finding with stable wire field names.
    """
    location = item.get("location")
    return Issue(
        severity=str(item.get("severity", "error")),
        code=str(item.get("code", "NATIVE_ISSUE")),
        message=str(item.get("message", "")),
        layer=str(item.get("layer", default_layer)),
        location=str(location) if location is not None else None,
    )


def issues_from_rust(
    raw: Sequence[Mapping[str, Any] | RustIssueDict],
    *,
    default_layer: str = "xsd",
) -> list[Issue]:
    """
    Convert a sequence of Rust issue mappings into :class:`Issue` rows.

    Parameters
    ----------
    raw : Sequence[Mapping[str, Any] or RustIssueDict]
        Native engine findings.
    default_layer : str, optional
        Fallback layer. By default ``'xsd'``.


    Returns
    -------
    list[Issue]
        Converted findings.
    """
    return [issue_from_rust_mapping(item, default_layer=default_layer) for item in raw]


__all__ = ["RustIssueDict", "issue_from_rust_mapping", "issues_from_rust"]
