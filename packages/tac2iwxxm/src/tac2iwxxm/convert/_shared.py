"""Public ``convert()`` entrypoint (F6 products + F28 SWXA annex3 + iwxxm_us METAR/SPECI)."""

from __future__ import annotations

# Imports/constants consumed by exec'd part bodies.
import gzip
import os
import re
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any, cast
from xml.sax.saxutils import escape

from tac_decoding.match import MatchContext, match_tac
from tac_decoding.packs import load_packs

from tac2iwxxm.bulletin import BulletinSplitError, iwxxm_filename, parse_ahl
from tac2iwxxm.completeness import append_lost_group_issues
from tac2iwxxm.convert_allowlist import products_for
from tac2iwxxm.decode import decode_tac
from tac2iwxxm.emit_map import emit_with_map
from tac2iwxxm.exchange_output import default_ca_translation_centre
from tac2iwxxm.geometry.reference_point import UnknownVOR
from tac2iwxxm.ir_source import IR_SOURCE_ENV, resolve_ir_source
from tac2iwxxm.gml_ids import uuid_gml_ids
from tac2iwxxm.iwxxm_guards import refuse_nnnn_on_iwxxm
from tac2iwxxm.models import (
    AhlParts,
    ConvertIr,
    ConvertIssue,
    ConvertResult,
    PropagateResidualsConfig,
)
from tac2iwxxm.pack_ir_map import PackIrMapError, map_spans_to_convert_ir, pack_id_for_product
from tac2iwxxm.profile_registry import (
    EMIT_ANNEX3,
    EMIT_CA_ECCC,
    EMIT_CA_MSC_SIGMET,
    EMIT_IWXXM_US,
    EMIT_US_NWS_CONVECTIVE_SIGMET,
    resolve_semantic_profile,
    supported_iwxxm_versions_for_profile,
    supported_report_variants_for_profile,
)
from tac2iwxxm.location_indicator import location_indicator_xml
from tac2iwxxm.profiles.annex3 import obs_timestamp
from tac2iwxxm.profiles.annex3_emit import (
    emit_swxa_annex3,
    emit_vona_annex3,
)
from tac2iwxxm.profiles.ca_eccc import CA_IWXXM_VERSION
from tac2iwxxm.slot_builders.metar_speci import fold_observation_case, parse_metar_speci
from tac2iwxxm.slot_builders.sigmet_airmet import parse_airmet, parse_sigmet
from tac2iwxxm.slot_builders.sigmet_body import usage_marker
from tac2iwxxm.slot_builders.swxa import parse_swxa
from tac2iwxxm.slot_builders.taf import parse_taf
from tac2iwxxm.slot_builders.vaa_tca import parse_tca, parse_vaa
from tac2iwxxm.slot_builders.vona import parse_vona
from tac2iwxxm.soft_preview_incomplete import (
    incomplete_issues_from_ir,
    merge_incomplete_issues,
    soft_preview_should_fail,
)
from tac2iwxxm.taf_time_links import failed_preview_nil_element
from tac2iwxxm.time_anchor import (
    ImpossibleTacDay,
    anchor_from_bulletin_date,
    pop_bulletin_anchor,
    push_bulletin_anchor,
)
from tac2iwxxm.vona_duration import vona_iso_duration
from metar_shared.time_tokens import is_incomplete_issue_time_message

_SUPPORTED_PRODUCTS = frozenset({"METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "VAA", "TCA", "SWXA", "VONA"})

_SOURCE_UNAVAILABLE = {
    "us_nws_g_airmet": ("United States G-AIRMET conversion is unavailable until a text bulletin is on file."),
    "us_nws_vona": (
        "United States volcano observatory notice conversion is unavailable until a complete notice is on file."
    ),
    "ca_msc_sigmet": ("Canadian SIGMET text conversion is unavailable until a text source is on file."),
}

_REPORT_STATUSES = frozenset({"NORMAL", "AMENDMENT", "CORRECTION"})

_REMARK_SPAN_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("malformed AO", re.compile(r"\bAO(?![12]\b)\w*\b")),
    ("malformed SLP", re.compile(r"\bSLP(?!\d{3}\b)\w*\b")),
    ("malformed PK WND", re.compile(r"\bPK\s+WND\b")),
)

# ICAO RMK plus national RMKS marker alias (CMO / Caribbean practice).
_RMK_TOKEN = re.compile(r"\bRMKS?\b")
# Residual tokens that look like a remarks section opener but were not decoded.
_REMARKS_MARKER_RESIDUAL_TOKEN = re.compile(r"^RMK[A-Z]*$", re.IGNORECASE)

_PREVIEW_ROOTS = frozenset({"METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "VAA", "TCA", "SWXA", "VONA"})

_PREVIEW_NS = {
    "2025-2": "http://icao.int/iwxxm/2025-2",
    "2023-1": "http://icao.int/iwxxm/2023-1",
}

_UNRELIABLE_TAC = re.compile(r"\bINVALID\b", re.IGNORECASE)

_PRODUCT_LEAD = {
    "METAR": re.compile(r"^\s*METAR\b", re.IGNORECASE),
    "SPECI": re.compile(r"^\s*SPECI\b", re.IGNORECASE),
    "TAF": re.compile(r"^\s*TAF\b", re.IGNORECASE),
    "SIGMET": re.compile(r"^\s*(?:[A-Z]{4}\s+)?SIGMET\b", re.IGNORECASE | re.MULTILINE),
    "AIRMET": re.compile(r"^\s*(?:[A-Z]{4}\s+)?AIRMET\b", re.IGNORECASE | re.MULTILINE),
    "VAA": re.compile(r"VA\s+ADVISORY\b", re.IGNORECASE),
    "TCA": re.compile(r"TC\s+ADVISORY\b", re.IGNORECASE),
    "SWXA": re.compile(r"SWX\s+ADVISORY\b", re.IGNORECASE),
    "VONA": re.compile(r"(?m)^\s*VONA\b", re.IGNORECASE),
}

_QUARANTINE_ROOT = {
    "METAR": "METAR",
    "SPECI": "SPECI",
    "TAF": "TAF",
    "SIGMET": "SIGMET",
    "AIRMET": "AIRMET",
    "VAA": "VolcanicAshAdvisory",
    "TCA": "TropicalCycloneAdvisory",
    "SWXA": "SpaceWeatherAdvisory",
    "VONA": "VolcanoObservatoryNoticeForAviation",
}

_STATION_AFTER_PRODUCT = re.compile(
    r"^\s*(?:METAR|SPECI|TAF)\s+(?:COR\s+)?(?P<station>[A-Z][A-Z0-9]{3})\b",
    re.IGNORECASE,
)

_REMARKS_HRT_EMIT_PROFILES = frozenset({EMIT_IWXXM_US, EMIT_CA_ECCC})

_PROPAGATE_RESIDUALS_DEFAULTS: PropagateResidualsConfig = {
    EMIT_ANNEX3: False,
    "icao_2025": False,
}

_STATUS_TEST = re.compile(r"(?im)^\s*STATUS:\s*TEST\s*$")

_THIS_IS_A_TEST = re.compile(r"THIS IS A TEST", re.IGNORECASE)

_EXERCISE_WORD = re.compile(r"\bEXER(?:CISE)?\b", re.IGNORECASE)

_RMK_LINE = re.compile(r"RMK\s*:\s*(.*)$", re.IGNORECASE)

_NEXT_FIELD = re.compile(r"^[A-Z0-9 /+]{2,}:")

_NIL_MISSING = "http://codes.wmo.int/common/nil/missing"

_VALID_6 = re.compile(r"\b(\d{2})(\d{2})(\d{2})/(\d{2})(\d{2})(\d{2})\b")

_VALID_4 = re.compile(r"\b(\d{2})(\d{2})/(\d{2})(\d{2})\b")

_ATS_UNIT = re.compile(r"\b([A-Z]{4})\s+(?:SIGMET|AIRMET)\b")

_ADVISORY_CENTRE = {
    "VAAC": re.compile(r"^VAAC:\s*(\S+)", re.MULTILINE),
    "TCAC": re.compile(r"^TCAC:\s*(\S+)", re.MULTILINE),
    "SWXC": re.compile(r"^SWXC:\s*(\S+)", re.MULTILINE),
    "SVO": re.compile(r"^SVO:[ \t]*(\S.*?)[ \t]*$", re.MULTILINE),
}

_ROOT_OPEN = re.compile(r"(<(?:iwxxm|iwxxm-ca):[A-Za-z]+\b)([^>]*)(>)", re.DOTALL)


def append_remarks_outcome_issues(
    *,
    tac: str,
    product_u: str,
    profile_l: str,
    include_national_remarks: bool,
    ir: dict[str, Any],
    residual_spans: list[Any],
    issues: list[ConvertIssue],
) -> None:
    """Append REMARKS_EXCLUDED / RETAINED / MARKER_RESIDUAL convert issues (T025).

    Parameters
    ----------
    tac:
        Source TAC text.
    product_u:
        Uppercased product id.
    profile_l:
        Resolved emit profile key.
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
    if remarks_were_present and ((profile_l == EMIT_ANNEX3) or (not include_national_remarks)):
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
    elif (
        remarks_were_present
        and include_national_remarks
        and profile_l in {EMIT_IWXXM_US, EMIT_CA_ECCC}
        and bool(ir.get("remarks_present"))
    ):
        rmk_match = _RMK_TOKEN.search(tac)
        issues.append(
            ConvertIssue(
                severity="info",
                code="REMARKS_RETAINED",
                message="National remarks after RMK/RMKS were kept in the IWXXM result.",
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


def append_unread_text_issues(
    *, tac: str, product_u: str, profile_l: str, ir: dict[str, Any], issues: list[ConvertIssue]
) -> None:
    """Append one issue for each part of the report that is not in the IWXXM.

    An advisory line that cannot be read is an error, other text a warning.

    Parameters
    ----------
    tac:
        Source TAC text.
    product_u:
        Product code such as ``SIGMET``.
    profile_l:
        Emit profile. Some text is written by one national profile only.
    ir:
        Convert intermediate representation; ``unread_lines`` holds the text that
        was left out, with the label of its line for an advisory or a VONA.
    issues:
        Mutable convert issue list to extend.

    Examples
    --------
    >>> def warn(tac, product, lines):
    ...     found = []
    ...     append_unread_text_issues(tac=tac, product_u=product, profile_l="annex3", ir=lines, issues=found)
    ...     return found[0].code, found[0].start, found[0].end
    >>> warn("MOV: N SLW", "TCA", {"unread_lines": [{"label": "MOV", "text": "N SLW"}]})
    ('TCA_LINE_UNREADABLE', 5, 10)
    >>> warn("SEV TURB MOV E 10-15KT", "SIGMET", {"unread_lines": [{"label": "", "text": "10-15KT"}]})
    ('TAC_TEXT_LEFT_OUT', 15, 22)
    """
    other_profile = [
        text
        for profile, key in ((EMIT_IWXXM_US, "us_only_text"), (EMIT_CA_ECCC, "ca_only_text"))
        # The convective SIGMET profile uses the writer of the US profile.
        if profile_l != profile and not (profile == EMIT_IWXXM_US and profile_l == EMIT_US_NWS_CONVECTIVE_SIGMET)
        for text in cast(list[str], ir.get(key) or [])
    ]
    lines = [
        line
        for line in cast(list[dict[str, str]], ir.get("unread_lines") or [])
        if line["label"] or not any(line["text"] in text for text in other_profile)
    ]
    lines.extend({"label": "", "text": " ".join(text.split())} for text in other_profile)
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
