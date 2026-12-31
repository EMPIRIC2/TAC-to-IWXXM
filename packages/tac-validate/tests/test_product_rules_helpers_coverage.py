"""Coverage gaps for product_rules helpers (F15 CI cov-fail-under=95)."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from tac_validate import membership
from tac_validate.api import lint
from tac_validate.models import Issue
from tac_validate.product_checks.cloud_tokens import is_valid_cloud_token
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.sigmet_airmet.sigmet_required_groups import _sigmet_validity_hours
from tac_validate.product_checks.swxa import _check_swxa_spacewx_membership
from tac_validate.product_checks.tokens import body_span
from tac_validate.product_checks.weather_tokens import (
    _consume_wx_descriptors,
    is_valid_weather_token,
    weather_candidate_tokens,
)
from tac_validate.product_rules import check_product_rules


def test_body_span_whitespace_only() -> None:
    start, end, body = body_span("   \n")
    assert body == ""
    assert start == 0
    assert end == 4


def test_weather_token_edge_cases() -> None:
    assert is_valid_weather_token("UP") is True
    assert is_valid_weather_token("//") is True
    assert is_valid_weather_token("++RA") is False
    assert is_valid_weather_token("+-RA") is False
    assert is_valid_weather_token("+") is False
    assert is_valid_weather_token("+VCSH") is False
    assert is_valid_weather_token("RA+") is False
    assert is_valid_weather_token("XYZ") is False
    assert is_valid_weather_token("TSRA") is True
    assert is_valid_weather_token("SHRA") is True
    assert is_valid_weather_token("-") is False
    # Descriptor-only residual → invalid; multi-phenomenon concatenation → valid.
    assert is_valid_weather_token("SH") is False
    assert is_valid_weather_token("VCSH") is True
    assert is_valid_weather_token("VCTS") is True
    assert is_valid_weather_token("TS") is True
    assert is_valid_weather_token("RASN") is True
    assert is_valid_weather_token("FZDZ") is True


def test_descriptor_consume_stops_when_one_character_remains() -> None:
    assert _consume_wx_descriptors("VCA") == "A"


def test_weather_token_rejects_a_bare_intensity_mark(monkeypatch: pytest.MonkeyPatch) -> None:
    class _MatchAny:
        @staticmethod
        def fullmatch(_token: str) -> object:
            return object()

    monkeypatch.setattr("tac_validate.product_checks.weather_tokens.WX_TOKEN_SHAPE", _MatchAny)
    assert is_valid_weather_token("+") is False


def test_weather_token_rejects_descriptors_that_leave_nothing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "tac_validate.product_checks.weather_tokens._consume_wx_descriptors",
        lambda _rest: "",
    )
    assert is_valid_weather_token("TSRA") is False


def test_vicinity_and_bare_thunderstorm_are_not_invalid_weather() -> None:
    report = lint(
        "METAR TNCM 081200Z 14006KT 9999 VCSH FEW020 28/24 Q1013=",
        product="METAR",
    )
    assert not any(issue.code == "INVALID_WEATHER" for issue in report.issues)
    bare = lint(
        "METAR TNCM 081200Z 14006KT 9999 TS FEW020 28/24 Q1013=",
        product="METAR",
    )
    assert not any(issue.code == "INVALID_WEATHER" for issue in bare.issues)


def test_unknown_cloud_base_with_cumulonimbus_is_a_cloud_token() -> None:
    assert is_valid_cloud_token("FEW///CB") is True
    assert is_valid_cloud_token("SCT///TCU") is True
    report = lint(
        "METAR TNCM 081200Z 14006KT 9999 FEW///CB 28/24 Q1013=",
        product="METAR",
    )
    assert not any(issue.code == "INVALID_CLOUD_TOKEN" for issue in report.issues)


def test_weather_candidates_skip_without_wind() -> None:
    assert weather_candidate_tokens(["METAR", "KJFK", "101200Z"]) == []
    assert weather_candidate_tokens(["18008KT"]) == []


def test_sigmet_validity_hours_edges() -> None:
    assert _sigmet_validity_hours("bad", "101200") is None
    assert _sigmet_validity_hours("320000", "010200") is None
    assert _sigmet_validity_hours("312200", "010200") == pytest.approx(4.0)


def test_add_token_issue_marks_the_whole_report_when_token_absent() -> None:
    issues: list[Issue] = []
    add_token_issue(
        issues,
        code="INVALID_REMARK",
        message="missing token span",
        core="METAR KJFK RMK AO2",
        body_start=0,
        body_end=20,
        token="NOTPRESENT",
        location="remark",
    )
    assert issues[0].start == 0
    assert issues[0].end == 20


def test_check_product_rules_unknown_product() -> None:
    assert check_product_rules("METAR KJFK=", "NOTAPRODUCT") == []


def test_taf_nil_with_amd_and_cor_emits_modifiers() -> None:
    report = lint("TAF AMD COR KJFK 231730Z NIL=", product="TAF")
    codes = {i.code for i in report.issues}
    assert "AMD_PRESENT" in codes
    assert "COR_PRESENT" in codes


def test_vaa_empty_volcano_field() -> None:
    tac = "VA ADVISORY\nDTG: 20040925/1900Z\nVAAC: TOKYO\nVOLCANO: \n"
    issues = check_product_rules(tac, "VAA")
    assert any(i.code == "MISSING_VOLCANO" for i in issues)


def test_tca_empty_tc_field() -> None:
    tac = "TC ADVISORY\nDTG: 20040925/1800Z\nTCAC: MIAMI\nTC: \n"
    issues = check_product_rules(tac, "TCA")
    assert any(i.code == "MISSING_TC" for i in issues)


def test_airmet_cnl_short_circuits_families() -> None:
    tac = "YUDD AIRMET 1 VALID 101200/101600 YUSO- YUDD FIR CNL="
    issues = check_product_rules(tac, "AIRMET")
    assert not any(i.code == "MULTIPLE_PHENOMENA" for i in issues)


def test_metar_nil_auto_and_cor_emit_info() -> None:
    tac = "METAR KJFK 101851Z AUTO COR NIL="
    codes = {i.code for i in check_product_rules(tac, "METAR")}
    assert {"AUTO_PRESENT", "COR_PRESENT"}.issubset(codes)


def test_metar_present_weather_membership_and_invalid(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "tac_validate.theme_checks.weather.weather_in_register",
        lambda _token: False,
    )
    tac = "METAR KJFK 121255Z 18008KT 10SM TSRA SCT040 22/18 A2992="
    membership_issues = [i for i in check_product_rules(tac, "METAR") if i.code == "UNKNOWN_WMO_MEMBERSHIP"]
    assert membership_issues
    assert any("present_or_forecast_weather" in i.message for i in membership_issues)

    invalid_tac = "METAR KJFK 121255Z 18008KT 10SM ZZWX SCT040 22/18 A2992="
    invalid = check_product_rules(invalid_tac, "METAR")
    assert any(i.code == "INVALID_WEATHER" for i in invalid)


def test_metar_cloud_membership_issues(monkeypatch: pytest.MonkeyPatch) -> None:
    real_is_member = membership.is_member

    def fake_is_member(family: str, token: str, sets=None) -> bool:
        if family == "cloud_amount" and token == "BKN":
            return False
        if family == "cloud_type" and token == "CB":
            return False
        return real_is_member(family, token, sets=sets)

    monkeypatch.setattr("tac_validate.theme_checks.cloud.membership.is_member", fake_is_member)
    amount_tac = "METAR KJFK 121255Z 18008KT 10SM BKN020 22/18 A2992="
    amount_issues = [i for i in check_product_rules(amount_tac, "METAR") if i.code == "UNKNOWN_WMO_MEMBERSHIP"]
    assert amount_issues

    type_tac = "METAR KJFK 121255Z 18008KT 10SM BKN020CB 22/18 A2992="
    type_issues = [i for i in check_product_rules(type_tac, "METAR") if i.code == "UNKNOWN_WMO_MEMBERSHIP"]
    assert type_issues


def test_swxa_spacewx_membership_branches() -> None:
    assert _check_swxa_spacewx_membership("DTG: 20201108/0100Z\nSWXC: DONLON\n", start=0) == []

    with patch.object(membership, "is_member", return_value=False):
        issues = _check_swxa_spacewx_membership(
            "DTG: 20201108/0100Z\nSWXC: DONLON\nSWX EFFECT: HF COM\nOBS SWX: 08/0100Z SEV HF COM\n",
            start=0,
        )
    assert any(i.code == "VALUE_NOT_LISTED" for i in issues)

    with patch.object(membership, "is_member", return_value=True):
        mod_issues = _check_swxa_spacewx_membership(
            "SWX EFFECT: HF COM\nOBS SWX: 08/0100Z MOD HF COM\n",
            start=0,
        )
    assert mod_issues == []
    no_severity = _check_swxa_spacewx_membership(
        "SWX EFFECT: HF COM\nOBS SWX: 08/0100Z HF COM\n",
        start=0,
    )
    assert no_severity == []


def test_vona_onset_and_dur_non_nil_skip_info() -> None:
    tac = "VONA ADVISORY\nDTG: 20201108/0100Z\nSVO: WASHINGTON\nVOLCANO: MOUNT TEST\nONSET: 20201108/0100Z\nDUR: 6 HR\n"
    codes = {i.code for i in check_product_rules(tac, "VONA")}
    assert "VONA_ONSET_NIL" not in codes
    assert "VONA_DUR_NIL" not in codes


def test_token_helpers_with_empty_or_missing_tokens(monkeypatch: pytest.MonkeyPatch) -> None:
    from tac_validate.product_checks import cloud_tokens
    from tac_validate.theme_checks import identity_order

    assert cloud_tokens._forecast_or_obs_segments(["TEMPO"]) == [["TEMPO"]]
    assert cloud_tokens._forecast_or_obs_segments([]) == []

    monkeypatch.setattr(cloud_tokens, "token_span_in_core", lambda *_args: None)
    issues: list[Issue] = []
    cloud_tokens.emit_nsc_layer_exclusivity(
        issues,
        product="METAR",
        tokens=["NSC", "BKN020"],
        core="unrelated",
        body_start=3,
        body_end=12,
    )
    assert issues[0].start == 3
    assert issues[0].end == 12

    assert identity_order._check_metar_speci_field_order(["METAR"], product="METAR", start=0, end=5) is None


def test_sigmet_airmet_remaining_noop_paths() -> None:
    from tac_validate.product_checks.sigmet_airmet import check_sigmet_airmet
    from tac_validate.product_checks.sigmet_airmet.airmet_checks import (
        check_airmet_movement_and_status,
        check_airmet_sequence_and_fir,
    )
    from tac_validate.product_checks.sigmet_airmet.sigmet_required_groups import check_sigmet_required_groups
    from tac_validate.product_checks.sigmet_airmet.tc_sigmet import check_tc_sigmet
    from tac_validate.product_checks.sigmet_airmet.va_sigmet import check_va_sigmet

    g2 = check_sigmet_required_groups(start=0, end=4, upper="TEST")
    assert not any(issue.code in {"SIGMET_SEQUENCE", "MISSING_SEQUENCE"} for issue in g2)
    airmet = check_airmet_sequence_and_fir(start=0, end=6, upper="AIRMET")
    assert not any(issue.code in {"SIGMET_SEQUENCE", "MISSING_SEQUENCE"} for issue in airmet)
    assert not any(issue.code == "FIR_OR_CTA" for issue in airmet)

    no_intensity = check_airmet_movement_and_status(start=0, end=6, upper="AIRMET OBS STNR")
    assert not any(issue.code == "INTENSITY_CHANGE" for issue in no_intensity)

    assert check_va_sigmet(start=0, end=4, upper="TEST") == []
    cancelled_va = check_va_sigmet(start=0, end=20, upper="SIGMET VA CNL")
    assert not any(issue.code == "MISSING_VA_VOLCANO" for issue in cancelled_va)

    assert check_tc_sigmet(start=0, end=4, upper="TEST") == []
    bare_tc = check_tc_sigmet(start=0, end=8, upper="SIGMET TC")
    assert bare_tc == []

    other_product = check_sigmet_airmet("TEST=", "VAA")
    assert isinstance(other_product, list)
