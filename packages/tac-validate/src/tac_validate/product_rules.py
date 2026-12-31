"""Product-specific TAC checklist and template-gate rules (F12 / E10-21).

Cite paraphrase tables in ``docs/domain/TAC_VALIDATION.md`` only - no Annex prose.
"""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.metar_speci import check_metar_speci
from tac_validate.product_checks.sigmet_airmet import check_sigmet_airmet
from tac_validate.product_checks.swxa import check_swxa
from tac_validate.product_checks.taf import check_taf
from tac_validate.product_checks.tca import check_tca
from tac_validate.product_checks.vaa import check_vaa
from tac_validate.product_checks.vona import check_vona
from tac_validate.value_bounds import check_value_bounds


def _template_rules(
    tac_text: str,
    product: str,
) -> list[Issue]:
    """
    Run product checklist / template-gate rules after parse-gate success.

    Parameters
    ----------
    tac_text : str
        Raw TAC text.
    product : str
        F6 product id.

    Returns
    -------
    list[Issue]
        Error-severity findings with spans when possible.
    """
    if product in {"METAR", "SPECI"}:
        return check_metar_speci(tac_text, product)
    if product == "TAF":
        from tac_validate.detectors import detector_mode, run_theme_pack

        if detector_mode() == "legacy":
            return check_taf(tac_text)
        return run_theme_pack("taf-core", tac_text, product)
    if product == "SIGMET":
        from tac_validate.detectors import detector_mode, run_theme_pack

        if detector_mode() == "legacy":
            return check_sigmet_airmet(tac_text, product)
        return run_theme_pack("sigmet-core", tac_text, product)
    if product == "AIRMET":
        from tac_validate.detectors import detector_mode, run_theme_pack

        if detector_mode() == "legacy":
            return check_sigmet_airmet(tac_text, product)
        return run_theme_pack("airmet-core", tac_text, product)
    if product == "VAA":
        from tac_validate.detectors import detector_mode, run_theme_pack

        if detector_mode() == "legacy":
            return check_vaa(tac_text)
        return run_theme_pack("vaa-core", tac_text, product)
    if product == "TCA":
        from tac_validate.detectors import detector_mode, run_theme_pack

        if detector_mode() == "legacy":
            return check_tca(tac_text)
        return run_theme_pack("tca-core", tac_text, product)
    if product == "SWXA":
        return check_swxa(tac_text)
    if product == "VONA":
        return check_vona(tac_text)
    return []


def check_product_rules(
    tac_text: str,
    product: str,
) -> list[Issue]:
    """
    Run the template rules and the value rules after parse-gate success.

    Parameters
    ----------
    tac_text : str
        Raw TAC text.
    product : str
        F6 product id.

    Returns
    -------
    list[Issue]
        Findings with spans when possible.
    """
    return _template_rules(tac_text, product) + check_value_bounds(tac_text, product)


__all__ = ["check_product_rules"]
