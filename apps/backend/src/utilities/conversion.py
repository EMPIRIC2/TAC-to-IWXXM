"""METAR TAC → IWXXM conversion utilities (tac2iwxxm cutover - T4.7)."""

from __future__ import annotations

import logging
import re
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from ..services.validation_orchestrator import ComprehensiveValidationResult
    from .metar_normalizer import (
        normalize_recent_weather_for_tac,
        normalize_recent_weather_tokens,
    )
else:
    try:
        from .metar_normalizer import (
            normalize_recent_weather_for_tac,
            normalize_recent_weather_tokens,
        )
    except ImportError:  # pragma: no cover - flat layout fallback
        from metar_normalizer import (  # type: ignore[import-not-found]
            normalize_recent_weather_for_tac,
            normalize_recent_weather_tokens,
        )

try:
    from .tac_parser import extract_airport_code
except (ImportError, ModuleNotFoundError):  # pragma: no cover - flat layout fallback
    from utilities.tac_parser import extract_airport_code  # type: ignore

logger = logging.getLogger(__name__)
try:
    from ..schemas.validation import ValidationLayer
except ImportError:  # pragma: no cover - flat layout fallback
    from schemas.validation import ValidationLayer


def _load_service_validation_error() -> type[Exception]:
    """
    Internal helper ``_load_service_validation_error``.

    Returns
    -------
    object
        Return value.
    """
    try:
        from ..services.validation import ValidationError

        return ValidationError
    except (ImportError, ModuleNotFoundError):  # pragma: no cover - flat layout fallback
        try:  # pragma: no cover
            from services.validation import ValidationError

            return ValidationError
        except (ImportError, ModuleNotFoundError):  # pragma: no cover

            class _FallbackValidationError(Exception):
                """Fallback validation error."""

                pass

            return _FallbackValidationError


ServiceValidationError = _load_service_validation_error()


def _normalize_issue_severity(value: object) -> str:
    """
    Internal helper ``_normalize_issue_severity``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    object
        Return value.
    """
    if value is None:
        return "info"
    raw = getattr(value, "value", value)
    text = str(raw or "info").strip().lower()
    if "." in text:
        text = text.rsplit(".", 1)[-1]
    if text in {"error", "warning", "info"}:
        return text
    return "info"


class ConversionError(Exception):
    """
    Raised when METAR to IWXXM conversion fails.

    Attributes
    ----------
    _ : object
        See implementation.
    """

    pass


def _extract_icao_from_tac(tac_text: str) -> str | None:
    """
    Internal helper ``_extract_icao_from_tac``.

    Parameters
    ----------
    tac_text : object
        Argument ``tac_text``.

    Returns
    -------
    object
        Return value.
    """
    icao = extract_airport_code(tac_text)
    if icao:
        return icao
    match = re.search(r"\b([A-Z][A-Z0-9]{3})\b", tac_text.upper())
    if match:
        return match.group(1)
    return None


def _detect_product(tac_text: str, default: str = "METAR") -> str:
    """
    Internal helper ``_detect_product``.

    Parameters
    ----------
    tac_text : object
        Argument ``tac_text``.
    default : object
        Argument ``default``.

    Returns
    -------
    object
        Return value.
    """
    match = re.search(r"\b(LWIS|SAWR|METAR|SPECI)\b", tac_text.upper())
    if match:
        token = match.group(1)
        if token in {"LWIS", "SAWR"}:
            return "METAR"
        return token
    return default.upper()


__all__ = [
    "ConversionError",
    "convert_metar_tac",
    "convert_metar_tac_with_metadata",
    "normalize_recent_weather_tokens",
]


def convert_metar_tac(tac_text: str, iwxxm_version: str | None = None) -> str:
    """
    Convert METAR/SPECI TAC text to IWXXM XML.

    Deprecated: prefer ``convert_metar_tac_with_metadata``.


    Parameters
    ----------
    tac_text : object
        Argument ``tac_text``.
    iwxxm_version : object
        Argument ``iwxxm_version``.

    Returns
    -------
    object
        Return value.
    """
    import warnings

    warnings.warn(
        "convert_metar_tac() is deprecated, use convert_metar_tac_with_metadata() instead",
        DeprecationWarning,
        stacklevel=2,
    )
    xml, _ = convert_metar_tac_with_metadata(
        tac_text,
        iwxxm_version=iwxxm_version,
        validate=False,
    )
    return xml


def _apply_recent_weather_normalization(
    tac_text: str,
    *,
    lenient: bool,
) -> str:
    """
    Internal helper ``_apply_recent_weather_normalization``.

    Parameters
    ----------
    tac_text : object
        Argument ``tac_text``.
    lenient : object
        Argument ``lenient``.

    Returns
    -------
    object
        Return value.
    """
    if not lenient:
        return tac_text

    normalized_tac, norm_warnings = normalize_recent_weather_for_tac(tac_text)
    for warning in norm_warnings:
        logger.info(
            "METAR recent-weather pre-normalization: '%s' at token index %d rewritten to '%s' (rule: %s)",
            warning["original"],
            warning["index"],
            warning["replacement"],
            warning["rule"],
        )

    return normalized_tac


def _bulletin_date_arg(reference_time: str | None) -> str:
    """
    Return YYYY-MM-DD for the library time anchor.

    Parameters
    ----------
    reference_time : str | None
        Operator timestamp. The first ten characters are the calendar date.
        ``None`` or a blank string uses the current UTC date.

    Returns
    -------
    str
        Calendar date passed to ``convert`` as ``bulletin_date``.
    """
    if reference_time is not None and reference_time.strip():
        text = reference_time.strip()
        return text[:10] if len(text) >= 10 else text
    return datetime.now(UTC).date().isoformat()


def convert_metar_tac_with_metadata(
    tac_text: str,
    iwxxm_version: str | None = None,
    reference_time: str | None = None,
    use_test_overrides: bool = False,
    validate: bool = True,
    validation_layers: list[str] | None = None,
    raise_on_validation_error: bool = False,
    lenient: bool = True,
    product: str | None = None,
    profile: str = "ICAO_2025",
    preview: bool = False,
    soft_preview_out: dict[str, Any] | None = None,
    emit_translation_centre: bool = False,
    translation_centre_designator: str = "",
    translation_centre_name: str = "",
    report_status: str | None = None,
    report_variant: str | None = None,
    propagate_residuals_to_remarks: bool | None = None,
    include_national_remarks: bool = True,
) -> tuple[str, ComprehensiveValidationResult | None]:
    """
    Convert TAC to IWXXM via ``tac2iwxxm`` and optionally validate.

    Parameters
    ----------
    tac_text :
        METAR or SPECI TAC.
    iwxxm_version :
        Target IWXXM release line (default ``2025-2``).
    reference_time :
        Bulletin date (``YYYY-MM-DD`` or a timestamp with that prefix). When
        omitted, the current UTC date is used so operator conversions are not
        pinned to example months.
    use_test_overrides :
        Reserved; ignored after gifts cutover.
    validate :
        Run validation orchestrator after conversion.
    validation_layers :
        Layer names for the orchestrator.
    raise_on_validation_error :
        Raise ``ConversionError`` when validation fails.
    lenient :
        Pre-normalize truncated recent-weather tokens before convert.
    product :
        ``METAR`` or ``SPECI``; auto-detected when omitted.
    profile :
        ``annex3`` or ``iwxxm_us``.
    preview :
        Soft-preview mode (): return best-effort XML instead of raising on
        parse/convert failure.
    soft_preview_out :
        Optional mutable dict. When ``preview=True``, filled with ``ok`` and
        ``failed_spans``. On any successful convert, also filled with
        ``convert_issues`` (tac2iwxxm non-fatal issues such as ``REMARKS_EXCLUDED``)
        when the caller passes a dict - including hard convert (EV-013 / #667).
    emit_translation_centre :
        When ``True``, emit ``translationCentre*`` on successful convert (E23-T2).
    translation_centre_designator :
        Designator when ``emit_translation_centre`` is true.
    translation_centre_name :
        Centre name when ``emit_translation_centre`` is true.
    report_status :
        Optional IWXXM ``reportStatus`` override (AHL BBB → reportStatus; EV-029 M2).
    propagate_residuals_to_remarks :
        When ``True``, fold decode residuals into remarks/HRT (or document no XML
        target on annex3). When ``None``, use the profile default (annex3 off).
    include_national_remarks :
        When ``False``, omit national RMK content from IWXXM even for profiles that
        normally keep remarks.

    Returns
    -------
    tuple
        ``(xml_string, validation_result)``; validation_result is None when validate=False.

    Raises
    ------
    ConversionError
        When conversion (or requested validation) fails and ``preview`` is False.
    """
    _ = use_test_overrides  # gifts-era knob; no-op after cutover
    bulletin_date = _bulletin_date_arg(reference_time)

    try:
        from tac2iwxxm import convert as tac2iwxxm_convert
    except ImportError as exc:
        raise ConversionError(f"tac2iwxxm unavailable: {exc}") from exc

    version = iwxxm_version or "2025-2"
    product_u = (product or _detect_product(tac_text)).upper()
    profile_l = (profile or "ICAO_2025").lower()

    tac_text = _apply_recent_weather_normalization(tac_text, lenient=lenient)

    result = tac2iwxxm_convert(
        tac_text,
        product=product_u,
        profile=profile_l,
        iwxxm_version=version,
        preview=preview,
        emit_translation_centre=emit_translation_centre,
        translation_centre_designator=translation_centre_designator,
        translation_centre_name=translation_centre_name,
        report_status=report_status,
        report_variant=report_variant,
        propagate_residuals_to_remarks=propagate_residuals_to_remarks,
        include_national_remarks=include_national_remarks,
        bulletin_date=bulletin_date,
    )
    if not result.ok or not result.xml:
        msgs = "; ".join(f"{i.code}: {i.message}" for i in result.issues) or "unknown convert failure"
        if preview and result.xml:
            failed_spans = [
                {
                    "start": int(i.start),
                    "end": int(i.end),
                    "code": i.code,
                    "message": i.message,
                }
                for i in result.issues
                if i.start is not None and i.end is not None
            ]
            if not failed_spans:
                try:
                    from src.utilities.soft_preview_incomplete import spans_from_incomplete_issues
                except ImportError:  # pragma: no cover - flat layout
                    from utilities.soft_preview_incomplete import spans_from_incomplete_issues

                failed_spans = [
                    {
                        "start": int(span["start"]),
                        "end": int(span["end"]),
                        "code": span["code"],
                        "message": span.get("message"),
                    }
                    for span in spans_from_incomplete_issues(
                        list(result.issues or []),
                        tac_text=tac_text,
                    )
                ]
            convert_issues = [
                {
                    "severity": _normalize_issue_severity(getattr(issue, "severity", None)),
                    "code": str(getattr(issue, "code", "") or ""),
                    "message": str(getattr(issue, "message", "") or ""),
                    "location": getattr(issue, "location", None),
                    "start": getattr(issue, "start", None),
                    "end": getattr(issue, "end", None),
                }
                for issue in (result.issues or [])
            ]
            if soft_preview_out is not None:
                soft_preview_out.clear()
                soft_preview_out["ok"] = False
                soft_preview_out["failed_spans"] = failed_spans
                soft_preview_out["convert_issues"] = convert_issues
            xml_string = result.xml
            if not xml_string.lstrip().startswith("<?xml"):
                xml_string = '<?xml version="1.0"?>\n' + xml_string
            return xml_string, None
        raise ConversionError(f"Conversion failed: {msgs}")

    if soft_preview_out is not None and preview:
        soft_preview_out.clear()
        soft_preview_out["ok"] = True
        soft_preview_out["failed_spans"] = []

    if soft_preview_out is not None:
        soft_preview_out["convert_issues"] = [
            {
                "severity": _normalize_issue_severity(getattr(issue, "severity", None)),
                "code": str(getattr(issue, "code", "") or ""),
                "message": str(getattr(issue, "message", "") or ""),
                "location": getattr(issue, "location", None),
                "start": getattr(issue, "start", None),
                "end": getattr(issue, "end", None),
            }
            for issue in (result.issues or [])
        ]

    xml_string = result.xml
    if not xml_string.lstrip().startswith("<?xml"):
        xml_string = '<?xml version="1.0"?>\n' + xml_string

    validation_result = None
    if validate:
        try:
            try:
                from ..services.validation_orchestrator import get_validation_orchestrator
            except (ImportError, ValueError):  # pragma: no cover - flat layout fallback
                from services.validation_orchestrator import get_validation_orchestrator

            orchestrator = get_validation_orchestrator()

            if validation_layers is None:
                validation_layers = [
                    "XML_WELLFORMED",
                    "XML_SCHEMA",
                    "SCHEMATRON",
                    "WMO_CODELISTS",
                ]

            layer_values = validation_layers or []
            mapped_layers: list[ValidationLayer] | None = None
            if layer_values:
                mapped: list[ValidationLayer] = []
                for layer_name in layer_values:
                    if isinstance(layer_name, ValidationLayer):
                        mapped.append(layer_name)
                    else:
                        mapped.append(ValidationLayer(str(layer_name).lower()))
                mapped_layers = mapped

            validation_result = orchestrator.validate_complete(
                tac_text=tac_text,
                xml_content=xml_string,
                version=version,
                layers=mapped_layers,
                stop_on_error=raise_on_validation_error,
            )

            if validation_result.is_valid:
                logger.info(
                    "Validation passed: %s layers, %s total issues",
                    len(validation_result.layers_passed),
                    len(validation_result.all_issues),
                )
            else:
                logger.warning(
                    "Validation failed: %s failed layers",
                    len(validation_result.layers_failed),
                )

            if raise_on_validation_error and not validation_result.is_valid:
                error_msgs = [
                    f"{i.code}: {i.message}"
                    for i in validation_result.all_issues
                    if i.level.value in ["ERROR", "CRITICAL"]
                ]
                raise ConversionError(
                    f"Validation failed with {len(error_msgs)} error(s):\n" + "\n".join(error_msgs[:5])
                )

        except ConversionError:
            raise
        except Exception as e:
            if raise_on_validation_error:
                raise ConversionError(f"Validation error: {e}") from e
            logger.error("Validation failed but continuing: %s", e)
            validation_result = None

    return xml_string, validation_result
