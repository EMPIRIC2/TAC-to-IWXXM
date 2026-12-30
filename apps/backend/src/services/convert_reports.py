"""Convert TAC text to IWXXM, one answer per report.

A single report, several reports and a bulletin all come through
:func:`split_reports` and :func:`convert_report`. [Corpus: api §convert]
[Corpus: fr FR-105 FR-071]
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import cast

from tac2iwxxm.heading_paste import HeadingPasteError, reports_for_convert
from tac2iwxxm.models import INCOMPLETE_CODES

from src.api_errors import api_error
from src.config.icao_opmet import get_icao_region
from src.models.public_api import ConvertedReport, ConvertOptions, Product
from src.schemas.icao_opmet import TranslationStatus
from src.schemas.validation import ValidationIssue, ValidationLayer
from src.services.remark_comment import keep_remarks
from src.services.station_health_recorder import record_tac_observation
from src.services.statistics import statistics_service
from src.services.tac_findings import ICAO_PROFILE, Finding, lint_findings, severity_of
from src.services.validation import ValidationService
from src.services.webhooks import webhook_service
from src.utilities.convert_stop_point import build_stop_point
from src.utilities.metar_normalizer import normalize_recent_weather_tokens
from src.utilities.step_times import StepTimes
from src.utilities.tac_input import manual_entries_with_offsets
from src.utilities.tac_parser import extract_airport_code
from tac2iwxxm import (
    BulletinSplitError,
    bbb_to_report_status,
    convert,
    infer_operator_ahl,
    parse_ahl,
    prepare_text_with_operator_ahl,
)

logger = logging.getLogger(__name__)

MAX_REPORTS = 100
_HEADING_HINT = "Use TTAAii CCCC YYGGgg (optional BBB), then one or more reports of the chosen product."
_XML_DECLARATION = '<?xml version="1.0"?>\n'
# Checks that must pass before a conversion; the other products have none.
_CHECKS: dict[str, list[ValidationLayer]] = {
    "METAR": [ValidationLayer.AIRPORT_ICAO, ValidationLayer.TAC_SYNTAX],
    "SPECI": [ValidationLayer.AIRPORT_ICAO, ValidationLayer.TAC_SYNTAX],
    "TAF": [ValidationLayer.AIRPORT_ICAO],
}


@dataclass(frozen=True)
class SourceReport:
    """
    One report to convert.

    Attributes
    ----------
    tac : str
        Report text.
    status : str | None
        Report status from the bulletin heading, or None without a heading.
    """

    tac: str
    status: str | None = None


def split_reports(text: str, options: ConvertOptions) -> list[SourceReport]:
    """
    Split a text into its reports.

    Parameters
    ----------
    text : str
        One report, several reports, or a bulletin with its heading.
    options : ConvertOptions
        Request inputs; ``heading`` is used when the text has none.

    Returns
    -------
    list[SourceReport]
        Reports in order.

    Raises
    ------
    HTTPException
        422 for XML, for a heading that is not valid and for a heading without a report.
    """
    if text.lstrip().startswith("<"):
        raise api_error(422, "not_tac", "The text is XML, not TAC.", "Send IWXXM to POST /api/v1/validate.")
    product = options.product.upper()
    heading = (options.heading or "").strip() or infer_operator_ahl(text, product=product)
    try:
        if heading:
            text = prepare_text_with_operator_ahl(text, heading)
        pasted = reports_for_convert(text, product)
    except (BulletinSplitError, HeadingPasteError) as exc:
        if exc.code == "empty_bulletin":
            message = "There is no report after the bulletin heading."
            raise api_error(422, "empty_bulletin", message, _HEADING_HINT) from exc
        raise api_error(
            422, "invalid_heading", f"The bulletin heading is not a valid {product} heading.", _HEADING_HINT
        ) from exc
    if pasted is None:
        return [SourceReport(tac) for tac, _ in manual_entries_with_offsets(text, product)]
    status = cast("str | None", bbb_to_report_status(parse_ahl(text).bbb))
    return [SourceReport(tac.strip(), status) for tac, _ in pasted.reports]


def _check_code(item: ValidationIssue) -> str:
    """
    Return the rule code of a check finding.

    Parameters
    ----------
    item : ValidationIssue
        Finding.

    Returns
    -------
    str
        ``AIRPORT_ICAO`` for a missing or malformed station, else the code of the finding.
    """
    if item.layer is ValidationLayer.AIRPORT_ICAO and item.code != "UNKNOWN_ICAO":
        return "AIRPORT_ICAO"
    return item.code or "VALIDATION_ERROR"


def _check_findings(tac: str, product: str) -> tuple[bool, list[Finding]]:
    """
    Run the checks that must pass before the conversion.

    Parameters
    ----------
    tac : str
        Report text.
    product : str
        TAC product in upper case.

    Returns
    -------
    tuple[bool, list[Finding]]
        Whether the report may be converted, and the findings.
    """
    layers = _CHECKS.get(product)
    if layers is None:
        return True, []
    result = ValidationService().validate_all_layers(tac, layers=layers)
    station = re.search(rf"\b{re.escape(extract_airport_code(tac) or '')}\b", tac)
    start, end = station.span() if station and station[0] else (None, None)
    return result.passed, [
        Finding(
            code=_check_code(item),
            severity=severity_of(item.level),
            message=item.message,
            step="lint",
            hint=item.suggestion,
            location=item.layer.value,
            start=start if item.layer is ValidationLayer.AIRPORT_ICAO else None,
            end=end if item.layer is ValidationLayer.AIRPORT_ICAO else None,
        )
        for layer in result.results
        for item in layer.issues
    ]


def _engine(report: SourceReport, options: ConvertOptions) -> tuple[str | None, list[Finding]]:
    """
    Convert one report that passed the checks.

    Parameters
    ----------
    report : SourceReport
        Report.
    options : ConvertOptions
        Request inputs.

    Returns
    -------
    tuple[str | None, list[Finding]]
        IWXXM document or None, and the findings of the converter.
    """
    tac, rewritten = normalize_recent_weather_tokens(report.tac)
    findings = [
        Finding(
            code="RECENT_WX_NORMALIZED",
            severity="info",
            message=(
                f"Recent weather {item['original']} is written as {item['replacement']} in the IWXXM, "
                "because the WMO code table needs a type of precipitation."
            ),
            step="convert",
            hint=f"Write {item['replacement']} in the TAC.",
        )
        for item in rewritten
    ]
    result = convert(
        tac,
        product=options.product.upper(),
        profile=ICAO_PROFILE,
        iwxxm_version=options.iwxxm_version,
        report_status=report.status,
        bulletin_date=(options.date or datetime.now(UTC).date()).isoformat(),
    )
    same_text = tac == report.tac
    findings += [
        Finding(
            code=item.code,
            severity=severity_of(item.severity),
            message=item.message,
            step="convert",
            location=item.location,
            start=item.start if same_text else None,
            end=item.end if same_text else None,
        )
        for item in result.issues
    ]
    if not result.ok or not result.xml:
        return None, findings
    xml = result.xml if result.xml.lstrip().startswith("<?xml") else _XML_DECLARATION + result.xml
    if options.keep_remarks:
        return keep_remarks(xml, report.tac, findings)
    return xml, findings


def converter_findings(tac: str, product: Product) -> list[Finding]:
    """
    Tell what a conversion of one report would leave out, without recording a conversion.

    Parameters
    ----------
    tac : str
        One report.
    product : Product
        TAC product.

    Returns
    -------
    list[Finding]
        Errors and warnings of the checks and the converter.
    """
    may_convert, findings = _check_findings(tac, product.upper())
    if may_convert:
        findings += _engine(SourceReport(tac), ConvertOptions(product=product))[1]
    return [item for item in findings if item.severity != "info"]


async def _record(report: ConvertedReport, options: ConvertOptions, duration_ms: int, times: StepTimes) -> None:
    """
    Log the conversion, tell the webhooks and update Station health.

    Parameters
    ----------
    report : ConvertedReport
        Answer for the report.
    options : ConvertOptions
        Request inputs.
    duration_ms : int
        Time the conversion took.
    times : StepTimes
        Times of the steps of the request.
    """
    airport = extract_airport_code(report.tac)
    first_error = next((item.message for item in report.issues if item.severity == "error"), None)
    done = report.iwxxm is not None
    try:
        with times.step("statistics"):
            translation_id = await statistics_service.log_translation(
                tac_message=report.tac,
                iwxxm_output=report.iwxxm,
                iwxxm_version=options.iwxxm_version,
                translation_status=TranslationStatus.SUCCESS if done else TranslationStatus.FAILED,
                validation_layers_passed=[layer.value for layer in _CHECKS.get(options.product.upper(), [])]
                if done
                else [],
                validation_errors=None if done else {"error": first_error},
                translation_duration_ms=duration_ms,
                icao_airport_code=airport,
                user_id=None,
            )
        with times.step("webhooks"):
            if done:
                await webhook_service.notify_translation_success(
                    translation_id=translation_id,
                    airport_code=airport or "UNKNOWN",
                    icao_region=get_icao_region(airport) if airport else "UNKNOWN",
                    iwxxm_version=options.iwxxm_version,
                    duration_ms=duration_ms,
                )
            else:
                await webhook_service.notify_translation_failed(
                    translation_id=translation_id,
                    airport_code=airport or "UNKNOWN",
                    error_type="conversion_failed",
                    error_message=first_error or "",
                )
    except Exception:
        logger.exception("The conversion could not be logged")
    if done:
        lint = [item.severity for item in report.issues if item.step == "lint"]
        with times.step("station_health"):
            record_tac_observation(
                tac_text=report.tac,
                product=options.product.upper(),
                source="convert",
                lint_error_count=lint.count("error"),
                lint_warning_count=lint.count("warning"),
                convert_ok=True,
                issue_codes=[item.code for item in report.issues],
            )


def unique_findings(findings: list[Finding]) -> list[Finding]:
    """
    Keep the first of findings that say the same.

    Parameters
    ----------
    findings : list[Finding]
        Findings of all steps.

    Returns
    -------
    list[Finding]
        One finding per code and message.
    """
    return list({(item.code, item.message): item for item in reversed(findings)}.values())[::-1]


async def convert_report(report: SourceReport, options: ConvertOptions, times: StepTimes) -> ConvertedReport:
    """
    Check and convert one report.

    Parameters
    ----------
    report : SourceReport
        Report.
    options : ConvertOptions
        Request inputs.
    times : StepTimes
        Times of the steps of the request.

    Returns
    -------
    ConvertedReport
        Answer for the report. A report that cannot be converted has no IWXXM and an error.
    """
    started = time.perf_counter()
    product = options.product.upper()
    with times.step("lint"):
        findings = lint_findings(report.tac, product)
    with times.step("checks"):
        may_convert, checks = _check_findings(report.tac, product)
    findings += checks
    iwxxm: str | None = None
    if may_convert:
        with times.step("convert"):
            iwxxm, notes = _engine(report, options)
        findings += notes
    has_error = any(item.severity == "error" for item in findings)
    if iwxxm is None and not has_error:
        findings.append(Finding("PARSE_ERROR", "error", "The report could not be converted.", "convert"))
    findings = unique_findings(findings)
    answer = ConvertedReport(
        ok=iwxxm is not None and not has_error,
        tac=report.tac,
        iwxxm=iwxxm,
        complete=iwxxm is not None and not any(item.code in INCOMPLETE_CODES for item in findings),
        stopped_at=build_stop_point(report.tac, findings),
        issues=[item.issue() for item in findings],
    )
    await _record(answer, options, int((time.perf_counter() - started) * 1000), times)
    return answer


__all__ = [
    "MAX_REPORTS",
    "SourceReport",
    "convert_report",
    "converter_findings",
    "split_reports",
    "unique_findings",
]
