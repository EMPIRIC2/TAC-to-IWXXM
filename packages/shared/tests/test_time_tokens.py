"""Coverage for ``metar_shared.time_tokens`` (Belize incomplete TAF issue time).

[Corpus: product §F15/F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest

from metar_shared.time_tokens import (
    classify_issue_time_token,
    find_taf_issue_time_hit,
    incomplete_issue_time_message,
    is_incomplete_issue_time_message,
)


@pytest.mark.parametrize(
    ("token", "kind"),
    [
        ("151055Z", "ok"),
        ("15055Z", "truncated"),
        ("15105Z", "truncated"),
        ("1Z", "truncated"),
        ("151055", "missing_z"),
        ("15105", "missing_z"),
        ("1510557Z", "overlong"),
        ("15A55Z", "invalid"),
        ("1512/1618", None),
        ("MZBZ", None),
        ("ABCDEZ", None),
    ],
)
def test_classify_issue_time_token(token: str, kind: str | None) -> None:
    assert classify_issue_time_token(token) == kind


@pytest.mark.parametrize(
    ("kind", "needle"),
    [
        ("truncated", "will not invent the missing digit"),
        ("missing_z", "missing trailing Z"),
        ("overlong", "wrong length"),
        ("invalid", "not a valid ddhhmmZ"),
        ("ok", "will not invent the missing digit"),
    ],
)
def test_incomplete_issue_time_message_kinds(kind: str, needle: str) -> None:
    msg = incomplete_issue_time_message("15055Z", kind=kind)  # type: ignore[arg-type]
    assert "15055Z" in msg
    assert needle in msg
    assert "151055Z" not in msg


def test_find_taf_issue_time_hit_truncated_and_ok() -> None:
    bad = "TAF MZBZ 15055Z 1512/1618 09010KT"
    tokens = bad.split()
    hit = find_taf_issue_time_hit(tokens, core=bad, body_start=0)
    assert hit is not None
    assert hit.token == "15055Z"
    assert hit.kind == "truncated"
    assert bad[hit.start : hit.end] == "15055Z"

    good = "TAF MZBZ 151055Z 1512/1618 09010KT"
    assert find_taf_issue_time_hit(good.split(), core=good, body_start=0) is None


def test_find_taf_issue_time_hit_edge_cases() -> None:
    assert find_taf_issue_time_hit(["TAF"], core="TAF", body_start=0) is None
    assert (
        find_taf_issue_time_hit(["TAF", "MZBZ"], core="TAF MZBZ", body_start=0) is None
    )
    # Station present but next token is validity (issue time absent) → None
    core = "TAF MZBZ 1512/1618 09010KT"
    assert find_taf_issue_time_hit(core.split(), core=core, body_start=0) is None
    # Skip CAVOK-shaped token when scanning for station
    cavok_lead = ["TAF", "CAVOK", "MZBZ", "15055Z"]
    hit_cavok = find_taf_issue_time_hit(
        cavok_lead, core="TAF CAVOK MZBZ 15055Z", body_start=0
    )
    assert hit_cavok is not None
    assert hit_cavok.token == "15055Z"
    # body_start offset applied
    core = "TAF MZBZ 15055Z 1512/1618"
    hit = find_taf_issue_time_hit(core.split(), core=core, body_start=2)
    assert hit is not None
    assert hit.start == 2 + core.find("15055Z")
    # AMD/COR skip then truncated
    amd = "TAF AMD MZBZ 15055Z 1512/1618"
    hit_amd = find_taf_issue_time_hit(amd.split(), core=amd, body_start=0)
    assert hit_amd is not None
    assert hit_amd.kind == "truncated"


def test_find_hit_when_token_not_in_core_falls_back_to_body_span() -> None:
    # Force miss: tokens claim 15055Z but core lacks it
    hit = find_taf_issue_time_hit(
        ["TAF", "MZBZ", "15055Z"],
        core="TAF MZBZ XXXXX",
        body_start=5,
    )
    assert hit is not None
    assert hit.start == 5
    assert hit.end == 5 + len("TAF MZBZ XXXXX")


def test_is_incomplete_issue_time_message() -> None:
    assert is_incomplete_issue_time_message(
        "This TAF issue time '15055Z' is incomplete. Use ddhhmmZ."
    )
    assert not is_incomplete_issue_time_message("unable to parse TAF header")
    assert not is_incomplete_issue_time_message("incomplete CNL")
