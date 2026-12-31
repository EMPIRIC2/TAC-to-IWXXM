"""Functions that let a detector pack run the checklist of a whole product."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.sigmet_airmet.checklist import check_sigmet_airmet
from tac_validate.product_checks.taf.checklist import check_taf
from tac_validate.product_checks.tca import check_tca
from tac_validate.product_checks.vaa import check_vaa


def hatch_taf(tac_text: str, product: str) -> list[Issue]:
    """Run the TAF checklist from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_taf('TAF KJFK 231730Z NIL=', 'TAF')]
    ['NIL_REPORT']
    """
    del product  # pack products: [TAF]
    return check_taf(tac_text)


def hatch_sigmet(tac_text: str, product: str) -> list[Issue]:
    """Run the SIGMET checklist from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_sigmet('SIGMET CNL=', 'SIGMET')]
    ['MISSING_CCCC', 'MISSING_VALID', 'SIGMET_CNL']
    """
    return check_sigmet_airmet(tac_text, product)


def hatch_airmet(tac_text: str, product: str) -> list[Issue]:
    """Run the AIRMET checklist from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_airmet('AIRMET 1 CNL=', 'AIRMET')]
    ['MISSING_CCCC', 'MISSING_VALID', 'SIGMET_SEQUENCE', 'MISSING_FIR_OR_CTA']
    """
    return check_sigmet_airmet(tac_text, product)


def hatch_vaa(tac_text: str, product: str) -> list[Issue]:
    """Run the VAA checklist from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_vaa('VA ADVISORY', 'VAA')]
    ['MISSING_DTG', 'MISSING_VAAC', 'MISSING_VOLCANO']
    """
    del product
    return check_vaa(tac_text)


def hatch_tca(tac_text: str, product: str) -> list[Issue]:
    """Run the TCA checklist from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_tca('TC ADVISORY', 'TCA')]
    ['MISSING_DTG', 'MISSING_MAX_WIND', 'MISSING_TC']
    """
    del product
    return check_tca(tac_text)
