"""Theme hatch wrappers."""

# ruff: noqa: F403, F405
# pyright: reportWildcardImportFromLibrary=false, reportConstantRedefinition=false, reportUnknownVariableType=false, reportUnknownParameterType=false, reportUnknownArgumentType=false, reportInvalidTypeForm=false, reportUnusedImport=false, reportPrivateUsage=false, reportGeneralTypeIssues=false, reportPrivateUsage=false, reportGeneralTypeIssues=false
from __future__ import annotations

from tac_validate.theme_checks.themes import *


def hatch_r1_order(tac_text: str, product: str) -> list[Issue]:
    """
    Declarative R1 residual: field-order only (CCCC / time via YAML).


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Declarative R1 residual: field-order only (CCCC / time via YAML).
    """
    start, end, _core, tokens = _tokens(tac_text)
    order_issue = _check_metar_speci_field_order(tokens, product=product, start=start, end=end)
    return [order_issue] if order_issue is not None else []


def hatch_r3(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for R3 pack.


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for R3 pack.
    """
    return r3_weather(tac_text, product)


def hatch_r4(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for R4 pack.


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for R4 pack.
    """
    return r4_cloud(tac_text, product)


def hatch_r4_membership(tac_text: str, product: str) -> list[Issue]:
    """
    Declarative R4 residual: WMO membership only (shape/CB via YAML).


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Declarative R4 residual: WMO membership only (shape/CB via YAML).
    """
    start, end, core, tokens = _tokens(tac_text)
    issues: list[Issue] = []
    for _i, cloud_tok in _cloud_candidate_tokens(tokens):
        if not _is_valid_cloud_token(cloud_tok):
            continue
        span = _token_span_in_core(core, cloud_tok, start)
        if span is None:
            cloud_start, cloud_end = start, end
        else:
            cloud_start, cloud_end = span
        parts = _LAYER_CLOUD_PARTS.fullmatch(cloud_tok)
        if parts is None:
            continue
        amount, ctype = parts.group(1), parts.group(2)
        if not membership.is_member("cloud_amount", amount):
            issues.append(
                _membership_issue(
                    product=product,
                    token=amount,
                    family="cloud_amount",
                    start=cloud_start,
                    end=cloud_end,
                    location="cloud",
                )
            )
        if ctype is not None and not membership.is_member("cloud_type", ctype):
            issues.append(
                _membership_issue(
                    product=product,
                    token=ctype,
                    family="cloud_type",
                    start=cloud_start,
                    end=cloud_end,
                    location="cloud",
                )
            )
    return issues


def hatch_r5(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for R5 pack.


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for R5 pack.
    """
    return r5_remarks(tac_text, product)


def hatch_r5_pk_wind(tac_text: str, product: str) -> list[Issue]:
    """
    Declarative R5 residual: PK WND (SLP/P/T shape via YAML).


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Declarative R5 residual: PK WND (SLP/P/T shape via YAML).
    """
    start, end, core, tokens = _tokens(tac_text)
    if "RMK" not in tokens:
        return []
    from tac_validate.product_rules_pkg._common import _RMK_PK_VAL, _append_remark_issue

    remark = tokens[tokens.index("RMK") + 1 :]
    issues: list[Issue] = []
    for i, tok in enumerate(remark):
        if tok != "PK":
            continue
        has_wnd = remark[i + 1 : i + 2] == ["WND"]
        if has_wnd and any(_RMK_PK_VAL.fullmatch(value) for value in remark[i + 2 : i + 3]):
            continue
        _append_remark_issue(
            issues,
            code="INVALID_REMARK",
            message=f"{product} malformed remark PK WND (need dddss/tt)",
            core=core,
            body_start=start,
            body_end=end,
            token="WND" if has_wnd else "PK",
        )
    return issues


def hatch_r8(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for R8 pack (NIL gate + modifiers).


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for R8 pack (NIL gate + modifiers).
    """
    nil = r8_nil_gate(tac_text, product)
    if nil is not None:
        return nil
    return r8_modifiers(tac_text, product)


def hatch_taf(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for TAF core checklist (A5-1 + F20 gates).


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for TAF core checklist (A5-1 + F20 gates).
    """
    del product  # pack products: [TAF]
    from tac_validate.product_rules_pkg.taf import _check_taf

    return _check_taf(tac_text)


def hatch_sigmet(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for SIGMET A6 / F23 checklist.


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for SIGMET A6 / F23 checklist.
    """
    from tac_validate.product_rules_pkg.sigmet_airmet import _check_sigmet_airmet

    return _check_sigmet_airmet(tac_text, product)


def hatch_airmet(tac_text: str, product: str) -> list[Issue]:
    """
    Detector hatch for AIRMET A6 / F24 checklist.


    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    list[Issue]
        Detector hatch for AIRMET A6 / F24 checklist.
    """
    from tac_validate.product_rules_pkg.sigmet_airmet import _check_sigmet_airmet

    return _check_sigmet_airmet(tac_text, product)
