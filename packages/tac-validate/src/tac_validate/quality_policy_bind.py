"""Bind a product to its TAC quality policy document id.

Owned by tac-validate so lint paths do not import tac2iwxxm ().
 [Corpus: product §F15]
"""

from __future__ import annotations

_PRODUCT_QUALITY: dict[str, str] = {
    "TAF": "annex3-taf-quality",
    "SIGMET": "annex3-sigmet-quality",
    "AIRMET": "annex3-airmet-quality",
    "VAA": "annex3-vaa-quality",
    "TCA": "annex3-tca-quality",
}


def resolve_tac_quality_policy_id(
    *,
    product: str | None = None,
    tac_policy: str | None = None,
) -> str:
    """
    Return the TAC quality policy id for ``product``.

    Parameters
    ----------
    product : str or None, optional
        Product family for product-specific quality documents.
    tac_policy : str or None, optional
        Explicit override (CLI ``--policy``).

    Returns
    -------
    str
        Policy document id under ``tac_validate/data/policies``.

    Examples
    --------
    >>> resolve_tac_quality_policy_id(product="TAF")
    'annex3-taf-quality'
    """
    return (tac_policy or "").strip() or _PRODUCT_QUALITY.get((product or "").strip().upper(), "annex3-metar-quality")


__all__ = ["resolve_tac_quality_policy_id"]
