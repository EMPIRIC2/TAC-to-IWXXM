"""Cloud, temperature, and QNH combination checks (WMO-No. 782)."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.wmo782.group_values import CLOUD_BAD_SUFFIX, CLOUD_LAYER, QNH, TEMP_PAIR, parse_temp_c


def check_cloud_temp_qnh(
    obs: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
    is_auto: bool,
) -> list[Issue]:
    """Check cloud order, count and type, VV beside cloud, the dew point and QNH.

    Examples
    --------
    >>> report = 'BKN040 SCT010 10/12 Q2992'
    >>> [issue.code for issue in check_cloud_temp_qnh(report.split(), product="METAR", core=report, body_start=0, body_end=25, is_auto=False)]
    ['CLOUD_HEIGHT_NOT_ASCENDING', 'TEMP_DEWPOINT_INVERSION', 'QNH_PREFIX_UNIT_MISMATCH']
    """
    issues: list[Issue] = []
    layers: list[tuple[str, int, str | None]] = []

    for tok in obs:
        m = CLOUD_LAYER.fullmatch(tok)
        if m:
            layers.append((tok, int(m.group(1)), m.group(2)))
        bad = CLOUD_BAD_SUFFIX.fullmatch(tok)
        if bad and bad.group(1) not in {"CB", "TCU"}:
            add_token_issue(
                issues,
                code="CLOUD_TYPE_SUFFIX_ONLY_CB_TCU",
                message=f"{product} Cloud type suffix outside CB TCU or AUTO ///",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="cloud",
            )
        if tok == "NCD" and not is_auto:
            add_token_issue(
                issues,
                code="NCD_REQUIRES_AUTO",
                message=f"{product} NCD without AUTO",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="cloud",
            )

    heights = [h for _, h, _ in layers]
    if heights != sorted(heights) and layers:
        add_token_issue(
            issues,
            code="CLOUD_HEIGHT_NOT_ASCENDING",
            message=f"{product} cloud layer heights are not in ascending order",
            core=core,
            token=layers[0][0],
            body_start=body_start,
            body_end=body_end,
            location="cloud",
        )
    has_conv = any(suf in {"CB", "TCU"} for _, _, suf in layers)
    if len(layers) > 3 and not (len(layers) == 4 and has_conv):
        add_token_issue(
            issues,
            code="CLOUD_LAYER_COUNT_EXCEEDED",
            message=f"{product} reports more than three cloud groups without a CB/TCU fourth-layer exemption",
            core=core,
            token=layers[3][0],
            body_start=body_start,
            body_end=body_end,
            location="cloud",
        )
    by_h: dict[int, set[str]] = {}
    for _, h, suf in layers:
        if suf:
            by_h.setdefault(h, set()).add(suf)
    if any("CB" in s and "TCU" in s for s in by_h.values()) and layers:
        add_token_issue(
            issues,
            code="CLOUD_COMMON_BASE_CB_TCU",
            message=f"{product} should merge CB and TCU that share a common base into one cloud group",
            core=core,
            token=layers[0][0],
            body_start=body_start,
            body_end=body_end,
            location="cloud",
        )

    vv = next((t for t in obs if t.startswith("VV")), None)
    if vv and (layers or any(t in {"NSC", "NCD", "CAVOK"} for t in obs)):
        add_token_issue(
            issues,
            code="VV_EXCLUDES_CLOUD_LAYERS",
            message=f"{product} VV group mixed with cloud layers NSC NCD or CAVOK",
            core=core,
            token=vv,
            body_start=body_start,
            body_end=body_end,
            location="cloud",
        )

    temp_tok = next((t for t in obs if TEMP_PAIR.fullmatch(t)), None)
    if temp_tok:
        left, right = temp_tok.split("/", 1)
        air_c = parse_temp_c(left)
        dew_c = parse_temp_c(right)
        if air_c is not None and dew_c is not None and dew_c > air_c:
            add_token_issue(
                issues,
                code="TEMP_DEWPOINT_INVERSION",
                message=f"{product} dew-point temperature is higher than air temperature",
                core=core,
                token=temp_tok,
                body_start=body_start,
                body_end=body_end,
                location="temperature",
            )

    for tok in obs:
        q = QNH.fullmatch(tok)
        if not q:
            continue
        if q.group("digits") == "////":
            add_token_issue(
                issues,
                code="QNH_MISSING_AS_SOLIDUS",
                message=f"{product} encodes missing QNH as {tok}",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="pressure",
            )
        else:
            digits = int(q.group("digits"))
            pre = q.group("pre")
            if (pre == "Q" and digits > 2000) or (pre == "A" and digits < 2000):
                add_token_issue(
                    issues,
                    code="QNH_PREFIX_UNIT_MISMATCH",
                    message=f"{product} Q with inHg-like digits or A with hPa-like digits",
                    core=core,
                    token=tok,
                    body_start=body_start,
                    body_end=body_end,
                    location="pressure",
                )
    return issues
