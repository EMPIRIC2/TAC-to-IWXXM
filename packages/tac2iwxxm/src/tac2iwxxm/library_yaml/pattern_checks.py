"""Check the regular expressions of a rule library."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.library_assets import LibraryKind
from tac2iwxxm.library_yaml.yaml_values import list_value, mapping_value, text_value
from tac2iwxxm.models import CaptureSummary, RegexDiagnostic

_NESTED_QUANTIFIER = re.compile(r"[+*][?+]|\{\d+,\}\+|\{0,")


def extract_patterns(kind: LibraryKind, data: dict[str, Any]) -> list[tuple[str, str, str | None]]:
    """
    List the regular expressions of a rule library.

    Parameters
    ----------
    kind : LibraryKind
        Kind of library.
    data : dict[str, Any]
        Values read from the YAML file.

    Returns
    -------
    list[tuple[str, str, str | None]]
        Path, pattern and sample text of each expression.

    Examples
    --------
    >>> extract_patterns("tac_validation", {"rules": [{"pattern": "^TAF"}]})
    [('rules[0].pattern', '^TAF', None)]
    """
    found: list[tuple[str, str, str | None]] = []
    rows: list[object]
    key: str
    if kind == "tac_validation":
        rows = list_value(data.get("rules"))
        key = "rules"
        fields = ("pattern", "regex")
    elif kind == "iwxxm_validation":
        rows = list_value(data.get("custom_rules"))
        if not rows:
            rows = list_value(data.get("rules"))
        key = "custom_rules"
        fields = ("regex", "pattern")
    elif kind == "decoding":
        rows = list_value(data.get("entries"))
        key = "entries"
        fields = ("regex", "pattern", "token")
    elif kind == "conversion":
        rows = list_value(data.get("rules"))
        key = "rules"
        fields = ("pattern", "regex")
    else:
        rows = list_value(data.get("transforms"))
        key = "transforms"
        fields = ("pattern", "regex")

    for index, row in enumerate(rows):
        row_map = mapping_value(row)
        if not row_map and not isinstance(row, dict):
            continue
        pattern: str | None = None
        for field_name in fields:
            pattern = text_value(row_map.get(field_name))
            if pattern:
                break
        if kind == "iwxxm_validation" and pattern and pattern.startswith(("/", "iwxxm:")):
            continue
        if kind == "decoding" and pattern and not any(ch in pattern for ch in r".*+?[](){}|"):
            continue
        if pattern:
            sample_key = "sample" if "sample" in row_map else "token"
            found.append((f"{key}[{index}].pattern", pattern, text_value(row_map.get(sample_key))))
    return found


def diagnose_regex(pattern: str, *, sample: str | None = None, path: str = "pattern") -> RegexDiagnostic:
    """
    Compile one pattern and classify ok / warn / fail.

    Parameters
    ----------
    pattern : str
        Regular expression to compile.

    sample : str | None, optional
        Sample TAC or text to try.

    path : str, optional
        Path recorded on the diagnostic.

    Returns
    -------
    RegexDiagnostic
        One pattern and classify ok / warn / fail.
    """
    try:
        compiled = re.compile(pattern)
    except re.error as exc:
        return RegexDiagnostic(
            path=path,
            pattern=pattern,
            severity="fail",
            message=f"Does not compile: {exc}",
        )

    names = compiled.groupindex
    captures = tuple(
        CaptureSummary(index=index, name=name) for name, index in sorted(names.items(), key=lambda item: item[1])
    )
    if not captures:
        captures = tuple(CaptureSummary(index=i, name=f"group{i}") for i in range(1, compiled.groups + 1))

    sample_matched: bool | None = None
    if sample is not None:
        sample_matched = compiled.search(sample) is not None
        if not sample_matched:
            return RegexDiagnostic(
                path=path,
                pattern=pattern,
                severity="fail",
                message="Required sample has no match",
                captures=captures,
                sample_matched=False,
            )

    if _NESTED_QUANTIFIER.search(pattern) or (compiled.groups and not names):
        return RegexDiagnostic(
            path=path,
            pattern=pattern,
            severity="warn",
            message="Compiles, but may backtrack or leave unnamed groups unused",
            captures=captures,
            sample_matched=sample_matched,
        )
    return RegexDiagnostic(
        path=path,
        pattern=pattern,
        severity="ok",
        message="Compiles",
        captures=captures,
        sample_matched=sample_matched,
    )


__all__ = ["diagnose_regex", "extract_patterns"]
