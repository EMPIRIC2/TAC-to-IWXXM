"""Read a detector pack from YAML."""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any, Literal, cast

import yaml

from tac_validate.detectors.models import (
    DetectorError,
    DetectorKind,
    DetectorPack,
    DetectorRule,
    DetectorStage,
    EmitSpec,
    PreprocessSpec,
)


def _re_flags(names: Sequence[object]) -> int:
    """Turn the flag names of a rule into a value for ``re``."""
    flags = 0
    for name in names:
        if not isinstance(name, str):
            msg = "flags entries must be strings"
            raise DetectorError(msg)
        key = name.strip().upper()
        if key == "IGNORECASE":
            flags |= re.IGNORECASE
        elif key == "MULTILINE":
            flags |= re.MULTILINE
        elif key == "DOTALL":
            flags |= re.DOTALL
        else:
            msg = f"unsupported flag {name!r}"
            raise DetectorError(msg)
    return flags


def _parse_preprocess(raw: object) -> PreprocessSpec:
    """Read which part of the report a rule looks at."""
    if raw is None:
        return PreprocessSpec()
    if not isinstance(raw, dict):
        msg = "preprocess must be a mapping"
        raise DetectorError(msg)
    data = cast(dict[str, object], raw)
    before = data.get("before")
    before_s = before.strip() if isinstance(before, str) and before.strip() else None
    before_any_raw = data.get("before_any")
    before_any: tuple[str, ...] = ()
    if isinstance(before_any_raw, list):
        items = cast(list[object], before_any_raw)
        before_any = tuple(item.strip() for item in items if isinstance(item, str) and item.strip())
    elif before_any_raw is not None:
        raise DetectorError("preprocess.before_any must be a list of strings")
    after = data.get("after")
    after_s = after.strip() if isinstance(after, str) and after.strip() else None
    exclude = bool(data.get("exclude_ahl_lines", False))
    strip_term = bool(data.get("strip_terminator", True))
    return PreprocessSpec(
        before=before_s,
        before_any=before_any,
        after=after_s,
        exclude_ahl_lines=exclude,
        strip_terminator=strip_term,
    )


def _parse_emit(raw: object, *, required: bool) -> EmitSpec | None:
    """Read the issue a rule raises."""
    if raw is None:
        if required:
            msg = "emit spec required"
            raise DetectorError(msg)
        return None
    if not isinstance(raw, dict):
        msg = "emit spec must be a mapping"
        raise DetectorError(msg)
    data = cast(dict[str, object], raw)
    code = data.get("code")
    if not isinstance(code, str) or not code.strip():
        msg = "emit.code is required"
        raise DetectorError(msg)
    location_raw = data.get("location")
    location = location_raw.strip() if isinstance(location_raw, str) and location_raw.strip() else None
    message = data.get("message_template")
    if not isinstance(message, str) or not message.strip():
        msg = "emit.message_template is required"
        raise DetectorError(msg)
    group_raw = data.get("capture_group", 0)
    if not isinstance(group_raw, int) or group_raw < 0:
        msg = "capture_group must be a non-negative int"
        raise DetectorError(msg)
    span_raw = data.get("span", "match")
    if span_raw not in ("match", "body"):
        msg = "span must be match or body"
        raise DetectorError(msg)
    span: Literal["match", "body"] = "body" if span_raw == "body" else "match"
    return EmitSpec(
        code=code.strip(),
        location=location,
        message_template=message,
        capture_group=group_raw,
        span=span,
    )


def _parse_rule(raw: object) -> DetectorRule:
    """Read one rule."""
    if not isinstance(raw, dict):
        msg = "rule must be a mapping"
        raise DetectorError(msg)
    data = cast(dict[str, object], raw)
    rid = data.get("id")
    if not isinstance(rid, str) or not rid.strip():
        msg = "rule.id is required"
        raise DetectorError(msg)
    kind_raw = data.get("kind")
    if kind_raw not in ("finditer", "require_search", "python", "token_scan"):
        msg = "rule.kind must be finditer, require_search, python, or token_scan"
        raise DetectorError(msg)
    kind: DetectorKind
    if kind_raw == "finditer":
        kind = "finditer"
    elif kind_raw == "require_search":
        kind = "require_search"
    elif kind_raw == "token_scan":
        kind = "token_scan"
    else:
        kind = "python"
    skip_raw: object = data.get("skip_if_codes") or []
    if not isinstance(skip_raw, list) or not all(isinstance(x, str) for x in cast(list[object], skip_raw)):
        msg = "skip_if_codes must be a list of strings"
        raise DetectorError(msg)
    skip = tuple(str(x).strip() for x in cast(list[object], skip_raw) if str(x).strip())
    skip_match_raw = data.get("skip_if_match")
    skip_match = skip_match_raw.strip() if isinstance(skip_match_raw, str) and skip_match_raw.strip() else None
    max_raw = data.get("max_emits")
    max_emits: int | None
    if max_raw is None:
        max_emits = None
    elif isinstance(max_raw, int) and max_raw > 0:
        max_emits = max_raw
    else:
        msg = "max_emits must be a positive int"
        raise DetectorError(msg)
    pattern = data.get("pattern")
    pattern_s = pattern if isinstance(pattern, str) and pattern else None
    flags_raw: object = data.get("flags") or []
    if not isinstance(flags_raw, list):
        msg = "flags must be a list"
        raise DetectorError(msg)
    flags_list = cast(list[object], flags_raw)
    python_ref = data.get("python")
    python_s = python_ref.strip() if isinstance(python_ref, str) and python_ref.strip() else None
    if kind == "python":
        if not python_s:
            msg = "python kind requires python: ref"
            raise DetectorError(msg)
        return DetectorRule(
            id=rid.strip(),
            kind=kind,
            preprocess=_parse_preprocess(data.get("preprocess")),
            pattern=None,
            flags=0,
            skip_if_codes=skip,
            on_match=None,
            on_fail=None,
            python_ref=python_s,
            skip_if_match=skip_match,
            max_emits=max_emits,
        )
    if kind == "token_scan":
        select_raw = data.get("select") or pattern
        select_s = select_raw if isinstance(select_raw, str) and select_raw else None
        ok_raw = data.get("ok")
        ok_s = ok_raw if isinstance(ok_raw, str) and ok_raw else None
        if not select_s or not ok_s:
            msg = "token_scan requires select (or pattern) and ok"
            raise DetectorError(msg)
        on_ok = _parse_emit(data.get("on_ok"), required=False)
        on_fail = _parse_emit(data.get("on_fail"), required=False)
        if on_ok is None and on_fail is None:
            msg = "token_scan requires on_ok and/or on_fail"
            raise DetectorError(msg)
        return DetectorRule(
            id=rid.strip(),
            kind=kind,
            preprocess=_parse_preprocess(data.get("preprocess")),
            pattern=None,
            flags=_re_flags(flags_list),
            skip_if_codes=skip,
            on_match=None,
            on_fail=on_fail,
            python_ref=None,
            skip_if_match=skip_match,
            select_pattern=select_s,
            ok_pattern=ok_s,
            on_ok=on_ok,
            max_emits=max_emits,
        )
    if not pattern_s:
        msg = f"{kind} requires pattern"
        raise DetectorError(msg)
    on_match = _parse_emit(data.get("on_match"), required=(kind == "finditer"))
    on_fail = _parse_emit(data.get("on_fail"), required=(kind == "require_search"))
    return DetectorRule(
        id=rid.strip(),
        kind=kind,
        preprocess=_parse_preprocess(data.get("preprocess")),
        pattern=pattern_s,
        flags=_re_flags(flags_list),
        skip_if_codes=skip,
        on_match=on_match,
        on_fail=on_fail,
        python_ref=None,
        skip_if_match=skip_match,
        max_emits=max_emits,
    )


def parse_pack(data: object, *, source_path: str | None) -> DetectorPack:
    """Read a whole pack from the parsed YAML.

    Examples
    --------
    >>> parse_pack({'id': 'demo', 'products': ['taf'], 'rules': [{'id': 'r', 'kind': 'python', 'python': 'python:a:b'}]}, source_path=None).id
    'demo'
    """
    if not isinstance(data, dict):
        msg = "detector pack root must be a mapping"
        raise DetectorError(msg)
    mapping = cast(Mapping[str, Any], data)
    pid = mapping.get("id")
    if not isinstance(pid, str) or not pid.strip():
        msg = "id is required"
        raise DetectorError(msg)
    stage_raw = mapping.get("stage", "token")
    if stage_raw not in ("parse_gate", "token", "cross_field"):
        msg = "stage must be parse_gate, token, or cross_field"
        raise DetectorError(msg)
    products_raw: object = mapping.get("products") or []
    if not isinstance(products_raw, list) or not products_raw:
        msg = "products must be a non-empty list"
        raise DetectorError(msg)
    products = frozenset(str(p).strip().upper() for p in cast(list[object], products_raw))
    rules_raw: object = mapping.get("rules") or []
    if not isinstance(rules_raw, list) or not rules_raw:
        msg = "rules must be a non-empty list"
        raise DetectorError(msg)
    rules = tuple(_parse_rule(item) for item in cast(list[object], rules_raw))
    stage: DetectorStage
    if stage_raw == "parse_gate":
        stage = "parse_gate"
    elif stage_raw == "cross_field":
        stage = "cross_field"
    else:
        stage = "token"
    return DetectorPack(
        id=pid.strip(),
        stage=stage,
        products=products,
        rules=rules,
        source_path=source_path,
    )


def load_detector_pack(path: Path | str) -> DetectorPack:
    """
    Load one detector pack YAML file.


    Parameters
    ----------
    path : Path or str
        Path.

    Returns
    -------
    DetectorPack
        Load one detector pack YAML file.
    """
    file_path = Path(path)
    raw = yaml.safe_load(file_path.read_text(encoding="utf-8"))
    return parse_pack(raw, source_path=str(file_path))
