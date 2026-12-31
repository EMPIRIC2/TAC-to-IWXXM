"""Check a whole rule library file."""

from __future__ import annotations

import re
from typing import Any, cast

import yaml

from tac2iwxxm.library_assets import LIBRARY_KINDS, LibraryKind
from tac2iwxxm.library_yaml.numeric_checks import numeric_check_diagnostics
from tac2iwxxm.library_yaml.pattern_checks import diagnose_regex, extract_patterns
from tac2iwxxm.library_yaml.yaml_values import mapping_value, text_value
from tac2iwxxm.models import LibraryLifecycle, LibraryYamlReport

_URI_OR_SECRET = re.compile(
    r"(password|secret|token|credential|api[_-]?key|https?://|sftp://|amqps?://)",
    re.IGNORECASE,
)


def _secret_violation(data: dict[str, Any]) -> str | None:
    """
    Internal helper ``_secret_violation``.

    Parameters
    ----------
    data : dict[str, Any]
        Argument ``data``.

    Returns
    -------
    str | None
        Return value.
    """
    blob = yaml.safe_dump(data, sort_keys=False)
    if _URI_OR_SECRET.search(blob):
        return "Dissemination YAML must not include credentials or destination URIs"
    return None


def validate_library_yaml(
    raw: str,
    *,
    expected_kind: LibraryKind | None = None,
    lifecycle: LibraryLifecycle = "draft",
) -> LibraryYamlReport:
    """
    Parse YAML, enforce kind/name, and collect regex diagnostics.

    Parameters
    ----------
    raw : str
        Library YAML mapping.

    expected_kind : LibraryKind | None, optional
        Expected library kind.

    lifecycle : LibraryLifecycle, optional
        Library lifecycle value.

    Returns
    -------
    LibraryYamlReport
        YAML, enforce kind/name, and collect regex diagnostics.
    """
    stripped = raw.strip()
    if not stripped:
        return LibraryYamlReport(
            valid_yaml=False,
            yaml_error="YAML is empty",
            kind=expected_kind,
            name=None,
            lifecycle=lifecycle,
            diagnostics=(),
            fail_count=1,
            warn_count=0,
            can_activate=False,
        )
    try:
        loaded_raw: object = yaml.safe_load(stripped)
    except yaml.YAMLError as exc:
        return LibraryYamlReport(
            valid_yaml=False,
            yaml_error=str(exc).split("\n", 1)[0],
            kind=expected_kind,
            name=None,
            lifecycle=lifecycle,
            diagnostics=(),
            fail_count=1,
            warn_count=0,
            can_activate=False,
        )
    if not isinstance(loaded_raw, dict):
        return LibraryYamlReport(
            valid_yaml=False,
            yaml_error="YAML root must be a mapping",
            kind=expected_kind,
            name=None,
            lifecycle=lifecycle,
            diagnostics=(),
            fail_count=1,
            warn_count=0,
            can_activate=False,
        )

    data = mapping_value(cast(object, loaded_raw))
    kind_raw = data.get("kind")
    kind: LibraryKind | None
    if isinstance(kind_raw, str) and kind_raw in LIBRARY_KINDS:
        kind = kind_raw
    else:
        kind = expected_kind
        return LibraryYamlReport(
            valid_yaml=False,
            yaml_error="kind must be one of the five library kinds",
            kind=expected_kind,
            name=text_value(data.get("name")),
            lifecycle=lifecycle,
            diagnostics=(),
            fail_count=1,
            warn_count=0,
            can_activate=False,
            data=data,
        )
    if expected_kind is not None and kind != expected_kind:
        return LibraryYamlReport(
            valid_yaml=False,
            yaml_error=f"kind must be {expected_kind}",
            kind=kind,
            name=text_value(data.get("name")),
            lifecycle=lifecycle,
            diagnostics=(),
            fail_count=1,
            warn_count=0,
            can_activate=False,
            data=data,
        )

    name = text_value(data.get("name"))
    if name is None:
        return LibraryYamlReport(
            valid_yaml=False,
            yaml_error="name is required",
            kind=kind,
            name=None,
            lifecycle=lifecycle,
            diagnostics=(),
            fail_count=1,
            warn_count=0,
            can_activate=False,
            data=data,
        )

    if kind == "dissemination":
        secret_error = _secret_violation(data)
        if secret_error is not None:
            return LibraryYamlReport(
                valid_yaml=False,
                yaml_error=secret_error,
                kind=kind,
                name=name,
                lifecycle=lifecycle,
                diagnostics=(),
                fail_count=1,
                warn_count=0,
                can_activate=False,
                data=data,
            )

    diagnostics = tuple(
        diagnose_regex(pattern, sample=sample, path=path) for path, pattern, sample in extract_patterns(kind, data)
    ) + numeric_check_diagnostics(kind, data)
    fail_count = sum(1 for item in diagnostics if item.severity == "fail")
    warn_count = sum(1 for item in diagnostics if item.severity == "warn")
    return LibraryYamlReport(
        valid_yaml=True,
        yaml_error=None,
        kind=kind,
        name=name,
        lifecycle=lifecycle,
        diagnostics=diagnostics,
        fail_count=fail_count,
        warn_count=warn_count,
        can_activate=fail_count == 0,
        data=data,
    )


__all__ = ["validate_library_yaml"]
