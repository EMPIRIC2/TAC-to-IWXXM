"""Product-specific TAC checklist and template-gate rules (F12 / E10-21).

Cite paraphrase tables in ``docs/domain/TAC_VALIDATION.md`` only - no Annex prose.
"""

# pyright: reportUnusedImport=false, reportPrivateUsage=false

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_rules_pkg._common import (  # noqa: F401
    _append_remark_issue,
    _body_span,
    _check_c1_multi_report,
    _check_metar_speci_field_order,
    _check_r8_pack,
    _cloud_candidate_tokens,
    _emit_token_info,
    _first_icao,
    _first_icao_index,
    _is_valid_cloud_token,
    _is_valid_weather_token,
    _issue,
    _membership_issue,
    _report_segment_count,
    _token_index,
    _token_span_in_core,
    _weather_candidate_tokens,
    _weather_in_register,
)
from tac_validate.product_rules_pkg.metar_speci import _check_metar_speci
from tac_validate.product_rules_pkg.sigmet_airmet import (  # noqa: F401
    _check_sigmet_airmet,
    _sigmet_validity_hours,
)
from tac_validate.product_rules_pkg.swxa import _check_swxa
from tac_validate.product_rules_pkg.taf import _check_taf
from tac_validate.product_rules_pkg.tca import _check_tca
from tac_validate.product_rules_pkg.vaa import _check_vaa
from tac_validate.product_rules_pkg.vona import _check_vona
from tac_validate.value_bounds import check_value_bounds


def _template_rules(
    tac_text: str,
    product: str,
    *,
    profile: str = "annex3",
) -> list[Issue]:
    """
    Run product checklist / template-gate rules after parse-gate success.

    Parameters
    ----------
    tac_text : str
        Raw TAC text.
    product : str
        F6 product id.
    profile : str, optional
        ``annex3`` or ``iwxxm_us``. Reserved for L5 overlay gating (EV-050 T3.3);
        WMO L3 membership checks are shared across profiles today. By default ``'annex3'``.

    Returns
    -------
    list[Issue]
        Error-severity findings with spans when possible.
    """
    if product in {"METAR", "SPECI"}:
        return _check_metar_speci(tac_text, product, profile=profile)
    if product == "TAF":
        from tac_validate.detectors import detector_mode, run_theme_pack
        from tac_validate.theme_checks import lint_profile

        if detector_mode() == "legacy":
            return _check_taf(tac_text, profile=profile)
        token = lint_profile.set(profile)
        try:
            return run_theme_pack("taf-core", tac_text, product)
        finally:
            lint_profile.reset(token)
    if product == "SIGMET":
        from tac_validate.detectors import detector_mode, run_theme_pack
        from tac_validate.theme_checks import lint_profile

        if detector_mode() == "legacy":
            return _check_sigmet_airmet(tac_text, product, profile=profile)
        token = lint_profile.set(profile)
        try:
            return run_theme_pack("sigmet-core", tac_text, product)
        finally:
            lint_profile.reset(token)
    if product == "AIRMET":
        from tac_validate.detectors import detector_mode, run_theme_pack
        from tac_validate.theme_checks import lint_profile

        if detector_mode() == "legacy":
            return _check_sigmet_airmet(tac_text, product, profile=profile)
        token = lint_profile.set(profile)
        try:
            return run_theme_pack("airmet-core", tac_text, product)
        finally:
            lint_profile.reset(token)
    if product == "VAA":
        from tac_validate.detectors import detector_mode, run_theme_pack
        from tac_validate.theme_checks import lint_profile

        if detector_mode() == "legacy":
            return _check_vaa(tac_text)
        token = lint_profile.set(profile)
        try:
            return run_theme_pack("vaa-core", tac_text, product)
        finally:
            lint_profile.reset(token)
    if product == "TCA":
        from tac_validate.detectors import detector_mode, run_theme_pack
        from tac_validate.theme_checks import lint_profile

        if detector_mode() == "legacy":
            return _check_tca(tac_text, profile=profile)
        token = lint_profile.set(profile)
        try:
            return run_theme_pack("tca-core", tac_text, product)
        finally:
            lint_profile.reset(token)
    if product == "SWXA":
        return _check_swxa(tac_text, profile=profile)
    if product == "VONA":
        return _check_vona(tac_text)
    return []


def check_product_rules(
    tac_text: str,
    product: str,
    *,
    profile: str = "annex3",
) -> list[Issue]:
    """
    Run the template rules and the value rules after parse-gate success.

    Parameters
    ----------
    tac_text : str
        Raw TAC text.
    product : str
        F6 product id.
    profile : str, optional
        ``annex3`` or ``iwxxm_us``. The value rules are the same for each. By default ``'annex3'``.

    Returns
    -------
    list[Issue]
        Findings with spans when possible.
    """
    return _template_rules(tac_text, product, profile=profile) + check_value_bounds(tac_text, product)


__all__ = ["check_product_rules"]
