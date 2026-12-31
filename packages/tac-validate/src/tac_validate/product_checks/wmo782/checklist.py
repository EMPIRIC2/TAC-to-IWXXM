"""All WMO-No. 782 checks of a METAR or SPECI, with the solidus, CAVOK and wind range checks."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import LAYER_CLOUD_TOKEN, WIND_DIR_VAR, WIND_PARSE, WX_SIGNIFICANT
from tac_validate.product_checks.tokens import token_span_in_core
from tac_validate.product_checks.wmo782.group_checks import check_wmo782_groups
from tac_validate.product_checks.wmo782.identity import check_wmo782_first_groups_and_modifiers
from tac_validate.product_checks.wmo782.visibility import check_wmo782_visibility_quality

_SOLIDUS_MANDATORY = re.compile(
    r"^(?:"
    r"/{2,6}\d{0,3}(?:KT|MPS)?"
    r"|\d{3}/{2}(?:KT|MPS)"
    r"|////(?:SM)?|/{6}(?:CB|TCU)?"
    r"|R\d{2}[LCR]?/{4,5}"
    r"|(?:FEW|SCT|BKN|OVC|VV)/{3}"
    r"|M?\d{2}/{2,3}"
    r"|[QA]/{4}"
    r")$"
)


def check_wmo782_metar_speci_quality(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Emit WMO-No. 782 METAR/SPECI combination checks (solidus, CAVOK, VRB, range).

    Parameters
    ----------
    tokens : list[str]
        Uppercased report tokens (no trailing ``=``).
    product : str
        ``METAR`` or ``SPECI``.
    core : str
        Uppercased body text used for spans.
    body_start : int
        Absolute start offset of the body in the TAC string.
    body_end : int
        Absolute end offset of the body in the TAC string.

    Returns
    -------
    list[Issue]
        Zero or more registry-backed issues.

    Examples
    --------
    >>> report = 'METAR KJFK 121255Z 18005KT CAVOK 4000'
    >>> [issue.code for issue in check_wmo782_metar_speci_quality(report.split(), product="METAR", core=report, body_start=0, body_end=37)]
    ['CAVOK_CONDITIONS_NOT_MET']
    """
    issues: list[Issue] = []
    is_auto = "AUTO" in tokens
    obs_tokens = tokens
    if "RMK" in tokens:
        obs_tokens = tokens[: tokens.index("RMK")]
    if "BECMG" in obs_tokens or "TEMPO" in obs_tokens or "NOSIG" in obs_tokens:
        cut = min(
            (obs_tokens.index(t) for t in ("BECMG", "TEMPO", "NOSIG") if t in obs_tokens),
            default=len(obs_tokens),
        )
        obs_tokens = obs_tokens[:cut]

    issues.extend(
        check_wmo782_first_groups_and_modifiers(
            tokens,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )
    issues.extend(
        check_wmo782_visibility_quality(
            obs_tokens,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
            is_auto=is_auto,
        )
    )

    if not is_auto:
        for tok in obs_tokens:
            if _SOLIDUS_MANDATORY.fullmatch(tok) or (tok.endswith(("KT", "MPS")) and "/" in tok):
                span = token_span_in_core(core, tok, body_start)
                start, end = (body_start, body_end) if span is None else span
                issues.append(
                    build_issue(
                        "MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
                        f"{product} uses solidus in {tok!r} for a missing or incorrect mandatory digit",
                        start=start,
                        end=end,
                        location="body",
                    )
                )
                break

    if "CAVOK" in obs_tokens:
        has_wx = any(WX_SIGNIFICANT.fullmatch(t) for t in obs_tokens if t not in {"CAVOK", "NSW", "NSC", "NCD"})
        has_layer = any(LAYER_CLOUD_TOKEN.fullmatch(t) for t in obs_tokens)
        has_cb_tcu = any(t.endswith(("CB", "TCU")) for t in obs_tokens)
        # Visibility groups that contradict CAVOK (≥10 km / CAVOK exclusivity).
        has_low_vis = False
        for tok in obs_tokens:
            if tok in {"CAVOK", "9999"} or tok.endswith("SM"):
                continue
            if re.fullmatch(r"\d{4}", tok) and int(tok) < 9999:
                has_low_vis = True
                break
        if has_wx or has_layer or has_cb_tcu or has_low_vis:
            span = token_span_in_core(core, "CAVOK", body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "CAVOK_CONDITIONS_NOT_MET",
                    f"{product} CAVOK is present with weather, cloud of operational significance, "
                    "or visibility below 10 km",
                    start=start,
                    end=end,
                    location="cavok",
                )
            )

    issues.extend(
        check_wmo782_groups(
            tokens,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )

    has_dir_var = any(WIND_DIR_VAR.fullmatch(t) for t in obs_tokens)
    for tok in obs_tokens:
        parsed = WIND_PARSE.fullmatch(tok)
        if parsed is None:
            continue
        direction = parsed.group("dir")
        speed = int(parsed.group("spd"))
        gust = parsed.group("gust")
        unit = parsed.group("unit")
        if direction == "VRB" and has_dir_var:
            span = token_span_in_core(core, tok, body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "WIND_VRB_MISUSE",
                    f"{product} wind {tok!r} uses VRB together with a directed variation group",
                    start=start,
                    end=end,
                    location="wind",
                )
            )
        # Physical range: hurricane-force mean in METAR; large gust spread.
        mean_kt = speed if unit == "KT" else speed * 2  # ~ m/s → kt for threshold compare
        if product == "METAR" and mean_kt >= 64:
            span = token_span_in_core(core, tok, body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "WIND_PHYSICAL_RANGE",
                    f"{product} mean wind {tok!r} is hurricane-force; confirm encode or prefer SPECI criteria",
                    start=start,
                    end=end,
                    location="wind",
                )
            )
        if gust is not None:
            gust_n = int(gust)
            spread = gust_n - speed
            spread_kt = spread if unit == "KT" else spread * 2
            if spread_kt >= 40:
                span = token_span_in_core(core, tok, body_start)
                start, end = (body_start, body_end) if span is None else span
                issues.append(
                    build_issue(
                        "WIND_PHYSICAL_RANGE",
                        f"{product} gust spread in {tok!r} is unusually large relative to the mean",
                        start=start,
                        end=end,
                        location="wind",
                    )
                )
    return issues
