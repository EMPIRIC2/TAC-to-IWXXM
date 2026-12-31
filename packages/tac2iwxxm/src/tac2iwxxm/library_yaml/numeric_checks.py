"""Check the number ranges of a rule library."""

from __future__ import annotations

import re
from typing import Any, cast

from tac2iwxxm.library_assets import LibraryKind
from tac2iwxxm.library_yaml.yaml_values import list_value, mapping_value, text_value
from tac2iwxxm.models import RegexDiagnostic
from tac2iwxxm.numeric_checks import evaluate_numeric_check, validate_numeric_check_shape


def _rule_rows_for_checks(kind: LibraryKind, data: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    """
    Internal helper ``_rule_rows_for_checks``.

    Parameters
    ----------
    kind : LibraryKind
        Argument ``kind``.

    data : dict[str, Any]
        Argument ``data``.

    Returns
    -------
    list[tuple[str, dict[str, Any]]]
        Return value.
    """
    found: list[tuple[str, dict[str, Any]]] = []
    if kind == "tac_validation":
        rows = list_value(data.get("rules"))
        key = "rules"
    elif kind == "iwxxm_validation":
        rows = list_value(data.get("custom_rules"))
        if not rows:
            rows = list_value(data.get("rules"))
        key = "custom_rules" if data.get("custom_rules") is not None else "rules"
    else:
        return found
    for index, row in enumerate(rows):
        row_map = mapping_value(row)
        if row_map:
            found.append((f"{key}[{index}]", row_map))
    return found


def numeric_check_diagnostics(
    kind: LibraryKind,
    data: dict[str, Any],
) -> tuple[RegexDiagnostic, ...]:
    """
    Check the number limits of a rule library.

    Parameters
    ----------
    kind : LibraryKind
        Kind of library.
    data : dict[str, Any]
        Values read from the YAML file.

    Returns
    -------
    tuple[RegexDiagnostic, ...]
        One finding for each wrong limit.

    Examples
    --------
    >>> numeric_check_diagnostics("tac_validation", {"rules": [{"pattern": "^TAF"}]})
    ()
    """
    out: list[RegexDiagnostic] = []
    for path, row in _rule_rows_for_checks(kind, data):
        if "check" not in row:
            continue
        check = row.get("check")
        shape_error = validate_numeric_check_shape(check)
        if shape_error is not None:
            out.append(
                RegexDiagnostic(
                    path=f"{path}.check",
                    pattern="",
                    severity="fail",
                    message=shape_error,
                )
            )
            continue
        if not isinstance(check, dict):
            continue
        check_map = cast(dict[str, Any], check)
        sample = text_value(row.get("sample"))
        if sample is None:
            continue
        field = text_value(check_map.get("field"))
        candidate: object = sample
        pattern = text_value(row.get("pattern")) or text_value(row.get("regex"))
        if pattern and field:
            try:
                compiled = re.compile(pattern)
            except re.error:
                continue
            match = compiled.search(sample)
            if match is not None:
                try:
                    candidate = match.group(field)
                except IndexError:
                    candidate = sample
        result = evaluate_numeric_check(check_map, candidate)
        if result is False:
            out.append(
                RegexDiagnostic(
                    path=f"{path}.check",
                    pattern=pattern or "",
                    severity="fail",
                    message="Sample value fails numeric check",
                    sample_matched=False,
                )
            )
    return tuple(out)


__all__ = ["numeric_check_diagnostics"]
