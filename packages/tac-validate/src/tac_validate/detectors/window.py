"""Cut the text a rule looks at, find its Python function, and build its issue."""

from __future__ import annotations

import importlib
import re
from typing import cast

from tac_validate.detectors.models import DetectorError, EmitSpec, PreprocessSpec, PythonDetector
from tac_validate.issue_registry import issue_from
from tac_validate.models import Issue
from tac_validate.product_checks.message_cleanup import strip_research_refs
from tac_validate.product_checks.patterns import AHL_HEADING_LINE


def prepare_window(body: str, prep: PreprocessSpec) -> tuple[str, int]:
    """Return the part of the report a rule looks at, and where it starts.

    Examples
    --------
    >>> from tac_validate.detectors.models import PreprocessSpec
    >>> prepare_window('METAR KJFK RMK AO2=', PreprocessSpec(before='RMK'))
    ('METAR KJFK ', 0)
    """
    text = body
    offset = 0
    if prep.strip_terminator and text.endswith("="):
        text = text[:-1]
    if prep.after:
        at = text.find(prep.after)
        if at >= 0:
            cut = at + len(prep.after)
            text = text[cut:]
            offset = cut
    if prep.before:
        at = text.find(prep.before)
        if at >= 0:
            text = text[:at]
    if prep.before_any:
        cuts = [text.find(marker) for marker in prep.before_any]
        valid = [cut for cut in cuts if cut >= 0]
        if valid:
            text = text[: min(valid)]
    if prep.exclude_ahl_lines:
        kept = [
            line
            for line in text.splitlines(keepends=True)
            if not AHL_HEADING_LINE.match(line.strip("\n").strip("\r").strip())
        ]
        text = "".join(kept)
        # Keep offset 0 so spans match legacy metar_speci visibility (stripped window
        # treated as starting at body start) — only when after was not applied.
        if not prep.after:
            offset = 0
    return text, offset


def resolve_python(ref: str) -> PythonDetector:
    """Return the function that a ``python:module:name`` reference points to.

    Examples
    --------
    >>> resolve_python('python:tac_validate.theme_checks:hatch_r3').__name__
    'hatch_r3'
    """
    if not ref.startswith("python:"):
        msg = f"python ref must start with python:: {ref!r}"
        raise DetectorError(msg)
    rest = ref[len("python:") :]
    if ":" not in rest:
        msg = f"python ref must be python:module:attr: {ref!r}"
        raise DetectorError(msg)
    module_name, _, attr = rest.rpartition(":")
    if not module_name or not attr:
        msg = f"python ref must be python:module:attr: {ref!r}"
        raise DetectorError(msg)
    module = importlib.import_module(module_name)
    fn = getattr(module, attr, None)
    if not callable(fn):
        msg = f"python detector not callable: {ref!r}"
        raise DetectorError(msg)
    return cast(PythonDetector, fn)


def emit_issue(
    emit: EmitSpec,
    *,
    product: str,
    body_start: int,
    body_end: int,
    window_offset: int,
    match: re.Match[str] | None,
) -> Issue:
    """Build the issue of a rule, at the match or for the whole report.

    Examples
    --------
    >>> from tac_validate.detectors.models import EmitSpec
    >>> spec = EmitSpec(code='MISSING_WIND', location='wind', message_template='{product} no wind')
    >>> emit_issue(spec, product='METAR', body_start=0, body_end=5, window_offset=0, match=None).message
    'METAR no wind'
    """
    capture = ""
    start = body_start
    end = body_end
    if emit.span == "match" and match is not None:
        group = emit.capture_group
        try:
            capture = match.group(group)
            start = body_start + window_offset + match.start(group)
            end = body_start + window_offset + match.end(group)
        except IndexError:
            capture = match.group(0)
            start = body_start + window_offset + match.start(0)
            end = body_start + window_offset + match.end(0)
    message = strip_research_refs(emit.message_template.format(product=product, capture=capture))
    return issue_from(
        emit.code,
        message=message,
        start=start,
        end=end,
        location=emit.location,
    )
