"""Report the text of a TAC that the IWXXM leaves out."""

from __future__ import annotations

import re
from typing import Any, cast

from tac2iwxxm.models import ConvertIssue
from tac2iwxxm.vona_duration import vona_iso_duration

# ICAO RMK plus national RMKS marker alias (CMO / Caribbean practice).
_RMK_TOKEN = re.compile(r"\bRMKS?\b")


# Residual tokens that look like a remarks section opener but were not decoded.
_REMARKS_MARKER_RESIDUAL_TOKEN = re.compile(r"^RMK[A-Z]*$", re.IGNORECASE)


def append_remarks_outcome_issues(
    *,
    tac: str,
    product_u: str,
    include_national_remarks: bool,
    ir: dict[str, Any],
    residual_spans: list[Any],
    issues: list[ConvertIssue],
) -> None:
    """Append REMARKS_EXCLUDED / MARKER_RESIDUAL convert issues (T025).

    Parameters
    ----------
    tac:
        Source TAC text.
    product_u:
        Uppercased product id.
    include_national_remarks:
        Operator / API national-remarks toggle.
    ir:
        Convert intermediate representation.
    residual_spans:
        Decode residual spans with ``text`` / ``start`` / ``end``.
    issues:
        Mutable convert issue list to extend.
    """
    remarks_were_present = bool(_RMK_TOKEN.search(tac)) and product_u in {"METAR", "SPECI"}
    if remarks_were_present:
        rmk_match = _RMK_TOKEN.search(tac)
        issues.append(
            ConvertIssue(
                severity="info",
                code="REMARKS_EXCLUDED",
                message="Remarks after RMK/RMKS stay out of the international report.",
                location="remarks",
                start=rmk_match.start() if rmk_match else None,
                end=rmk_match.end() if rmk_match else None,
            )
        )
    if include_national_remarks and product_u in {"METAR", "SPECI"} and not bool(ir.get("remarks_present")):
        marker_residuals = [r for r in residual_spans if _REMARKS_MARKER_RESIDUAL_TOKEN.match((r.text or "").strip())]
        if marker_residuals:
            first_marker = marker_residuals[0]
            issues.append(
                ConvertIssue(
                    severity="warning",
                    code="REMARKS_MARKER_RESIDUAL",
                    message=(
                        "A remarks-like token stayed residual while national remarks "
                        "are enabled; remarks were not mapped into IWXXM."
                    ),
                    location="remarks",
                    start=first_marker.start,
                    end=first_marker.end,
                )
            )


def append_vona_duration_issue(*, tac: str, ir: dict[str, Any], issues: list[ConvertIssue]) -> None:
    """Append VONA_DUR_UNREADABLE when ``DUR`` text is left out of the IWXXM.

    ``iwxxm:duration`` is a time period, so text that is not wholly days,
    hours and minutes has no valid form there.

    Parameters
    ----------
    tac:
        Source TAC text.
    ir:
        Convert intermediate representation; only VONA sets ``duration``.
    issues:
        Mutable convert issue list to extend.

    Examples
    --------
    >>> found = []
    >>> append_vona_duration_issue(tac="DUR: ONGOING", ir={"duration": "ONGOING"}, issues=found)
    >>> found[0].code, found[0].start, found[0].end
    ('VONA_DUR_UNREADABLE', 5, 12)
    """
    words = str(ir.get("duration") or "").split()
    text = " ".join(words)
    if not text or vona_iso_duration(text):
        return
    match = re.search(r"(?m)^\s*DUR\s*:\s*(" + r"\s+".join(map(re.escape, words)) + ")", tac)
    issues.append(
        ConvertIssue(
            severity="warning",
            code="VONA_DUR_UNREADABLE",
            message=(
                f'VONA DUR "{text}" could not be read as days, hours or minutes, so the duration was left out of the IWXXM.'
            ),
            location="duration",
            start=match.start(1) if match else None,
            end=match.end(1) if match else None,
        )
    )


def append_unread_text_issues(*, tac: str, product_u: str, ir: dict[str, Any], issues: list[ConvertIssue]) -> None:
    """Append one issue for each part of the report that is not in the IWXXM.

    An advisory line that cannot be read is an error, other text a warning.

    Parameters
    ----------
    tac:
        Source TAC text.
    product_u:
        Product code such as ``SIGMET``.
    ir:
        Convert intermediate representation; ``unread_lines`` holds the text that
        was left out, with the label of its line for an advisory or a VONA.
        ``us_only_text`` and ``ca_only_text`` hold national text that was recognised.
    issues:
        Mutable convert issue list to extend.

    Examples
    --------
    >>> def warn(tac, product, lines):
    ...     found = []
    ...     append_unread_text_issues(tac=tac, product_u=product, ir=lines, issues=found)
    ...     return found[0].code, found[0].start, found[0].end
    >>> warn("MOV: N SLW", "TCA", {"unread_lines": [{"label": "MOV", "text": "N SLW"}]})
    ('TCA_LINE_UNREADABLE', 5, 10)
    >>> warn("SEV TURB MOV E 10-15KT", "SIGMET", {"unread_lines": [{"label": "", "text": "10-15KT"}]})
    ('TAC_TEXT_LEFT_OUT', 15, 22)
    """
    national: list[str] = [*(ir.get("us_only_text") or []), *(ir.get("ca_only_text") or [])]
    lines = [
        line
        for line in cast(list[dict[str, str]], ir.get("unread_lines") or [])
        if line["label"] or not any(line["text"] in text for text in national)
    ]
    lines.extend({"label": "", "text": " ".join(text.split())} for text in national)
    for line in lines:
        label, text = line["label"], line["text"]
        found = None
        if label:
            # Labels can be split or lack the space in "+6HR", so allow any spacing.
            spaced = r"\s*".join(re.escape(part) for part in re.findall(r"[A-Z]+|\d+|\S", label.upper()))
            found = re.search(rf"(?mi)^[ \t]*{spaced}\s*:?", tac)
        if text and (found or not label):
            words = re.compile(r"\s+".join(map(re.escape, text.split())), re.IGNORECASE)
            found = words.search(tac, found.end() if found else 0) or found
        # A typed intensity change is a value that is not listed, so a warning (D-048).
        typed_value = label == "INTST CHANGE" and bool(text)
        if product_u in {"VAA", "TCA"} and label and not typed_value:
            what = (
                f'"{text}" could not be read and was left out of the IWXXM' if text else "has no value that can be read"
            )
            severity, code, message = "error", f"{product_u}_LINE_UNREADABLE", f"{product_u} line {label}: {what}."
        else:
            severity, code = "warning", "TAC_TEXT_LEFT_OUT"
            message = f'{product_u} text "{text}" was left out of the IWXXM: it could not be read or IWXXM has no place for it.'
        issues.append(
            ConvertIssue(
                severity=severity,
                code=code,
                message=message,
                location=label.lower() or "report text",
                start=found.start() if found else None,
                end=found.end() if found else None,
            )
        )


__all__ = ["append_remarks_outcome_issues", "append_unread_text_issues", "append_vona_duration_issue"]
