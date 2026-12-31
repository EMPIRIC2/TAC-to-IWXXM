"""Theme R4 of METAR and SPECI: cloud and vertical visibility."""

from __future__ import annotations

from tac_validate import membership
from tac_validate.cloud_amount import known_base_convective_cloud
from tac_validate.models import Issue
from tac_validate.product_checks.cloud_tokens import cloud_candidate_tokens, is_valid_cloud_token
from tac_validate.product_checks.issues import build_issue, membership_issue
from tac_validate.product_checks.patterns import LAYER_CLOUD_PARTS
from tac_validate.product_checks.tokens import report_tokens, token_span_in_core

R4_CODES = frozenset({"INVALID_CLOUD_TOKEN", "CLOUD_CB_OR_TCU", "UNKNOWN_WMO_MEMBERSHIP"})


def r4_cloud(tac_text: str, product: str) -> list[Issue]:
    """Check the cloud tokens and note CB and TCU.

    Examples
    --------
    >>> [issue.code for issue in r4_cloud('METAR KJFK 121255Z 18008KT 10SM OVC015CB 22/18=', 'METAR')]
    ['CLOUD_CB_OR_TCU']
    """
    start, end, core, tokens = report_tokens(tac_text)
    issues: list[Issue] = []
    for _i, cloud_tok in cloud_candidate_tokens(tokens):
        span = token_span_in_core(core, cloud_tok, start)
        if span is None:
            cloud_start, cloud_end = start, end
        else:
            cloud_start, cloud_end = span
        if not is_valid_cloud_token(cloud_tok):
            issues.append(
                build_issue(
                    "INVALID_CLOUD_TOKEN",
                    f"{product} invalid cloud/VV token {cloud_tok!r} - A3-2 #9 / research R4",
                    start=cloud_start,
                    end=cloud_end,
                    location="cloud",
                )
            )
            continue
        if cloud_tok.endswith("///") and cloud_tok[:3] in {"FEW", "SCT", "BKN", "OVC"}:
            issues.append(
                build_issue(
                    "CLOUD_TYPE_NOT_OBSERVABLE",
                    f"{product} cloud group {cloud_tok!r} uses /// because the convective cloud type was not observed",
                    start=cloud_start,
                    end=cloud_end,
                    location="cloud",
                )
            )
        parts = LAYER_CLOUD_PARTS.fullmatch(cloud_tok)
        if parts is not None:
            amount, ctype = parts.group(1), parts.group(2)
            if not membership.is_member("cloud_amount", amount):
                issues.append(
                    membership_issue(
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
                    membership_issue(
                        product=product,
                        token=ctype,
                        family="cloud_type",
                        start=cloud_start,
                        end=cloud_end,
                        location="cloud",
                    )
                )
        if known_base_convective_cloud(cloud_tok):
            issues.append(
                build_issue(
                    "CLOUD_CB_OR_TCU",
                    f"{product} cloud group {cloud_tok!r} includes convective type - research R4",
                    start=cloud_start,
                    end=cloud_end,
                    location="cloud",
                )
            )
    return issues


def hatch_r4(tac_text: str, product: str) -> list[Issue]:
    """Run the whole theme from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_r4('METAR KJFK 121255Z 18008KT 10SM XYZ040 22/18=', 'METAR')]
    ['INVALID_CLOUD_TOKEN']
    """
    return r4_cloud(tac_text, product)


def hatch_r4_membership(tac_text: str, product: str) -> list[Issue]:
    """Check only that WMO lists the cloud amount and type; the pack checks the form by pattern.

    Examples
    --------
    >>> [issue.code for issue in hatch_r4_membership('METAR KJFK 121255Z 18008KT 10SM BKN020CB 22/18=', 'METAR')]
    []
    """
    start, end, core, tokens = report_tokens(tac_text)
    issues: list[Issue] = []
    for _i, cloud_tok in cloud_candidate_tokens(tokens):
        if not is_valid_cloud_token(cloud_tok):
            continue
        span = token_span_in_core(core, cloud_tok, start)
        if span is None:
            cloud_start, cloud_end = start, end
        else:
            cloud_start, cloud_end = span
        parts = LAYER_CLOUD_PARTS.fullmatch(cloud_tok)
        if parts is None:
            continue
        amount, ctype = parts.group(1), parts.group(2)
        if not membership.is_member("cloud_amount", amount):
            issues.append(
                membership_issue(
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
                membership_issue(
                    product=product,
                    token=ctype,
                    family="cloud_type",
                    start=cloud_start,
                    end=cloud_end,
                    location="cloud",
                )
            )
    return issues
