"""Live canary issue upsert — one issue per host, closed when green. [Corpus: tests]"""

from __future__ import annotations

import json

import pytest
import scripts.ci.live_canary_issue as canary


class _Gh:
    def __init__(self, open_issues: list[dict]) -> None:
        self.open_issues = open_issues
        self.calls: list[list[str]] = []

    def __call__(self, args: list[str]) -> str:
        self.calls.append(args)
        if args[:2] == ["issue", "list"]:
            return json.dumps(self.open_issues)
        return ""


@pytest.fixture
def no_label(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(canary, "ensure_label", lambda repo: None)


@pytest.mark.unit
def test_failed_without_open_issue_creates_one(
    monkeypatch: pytest.MonkeyPatch, no_label: None
) -> None:
    gh = _Gh([])
    monkeypatch.setattr(canary, "_gh", gh)
    msg = canary.report("staging", "failed", "https://run/1", "o/r")
    assert msg == "opened canary issue for staging"
    create = next(c for c in gh.calls if c[:2] == ["issue", "create"])
    assert canary.issue_title("staging") in create
    assert canary.LABEL in create
    assert "https://run/1" in create[create.index("--body") + 1]


@pytest.mark.unit
def test_failed_with_open_issue_comments_instead_of_duplicating(
    monkeypatch: pytest.MonkeyPatch, no_label: None
) -> None:
    gh = _Gh([{"number": 42, "title": canary.issue_title("production")}])
    monkeypatch.setattr(canary, "_gh", gh)
    msg = canary.report("production", "failed", "https://run/2", "o/r")
    assert msg == "updated canary issue #42 for production"
    assert not any(c[:2] == ["issue", "create"] for c in gh.calls)
    comment = next(c for c in gh.calls if c[:2] == ["issue", "comment"])
    assert comment[2] == "42"


@pytest.mark.unit
def test_passed_closes_open_issue_or_is_noop(monkeypatch: pytest.MonkeyPatch) -> None:
    gh = _Gh([{"number": 7, "title": canary.issue_title("staging")}])
    monkeypatch.setattr(canary, "_gh", gh)
    assert (
        canary.report("staging", "passed", "https://run/3", "o/r")
        == "closed canary issue #7 for staging"
    )
    assert any(c[:3] == ["issue", "close", "7"] for c in gh.calls)
    gh2 = _Gh([])
    monkeypatch.setattr(canary, "_gh", gh2)
    assert (
        canary.report("staging", "passed", "https://run/4", "o/r")
        == "no open canary issue for staging"
    )


@pytest.mark.unit
def test_title_match_ignores_other_hosts(
    monkeypatch: pytest.MonkeyPatch, no_label: None
) -> None:
    gh = _Gh([{"number": 9, "title": canary.issue_title("production")}])
    monkeypatch.setattr(canary, "_gh", gh)
    assert (
        canary.report("staging", "failed", "https://run/5", "o/r")
        == "opened canary issue for staging"
    )


@pytest.mark.unit
def test_unknown_host_rejected() -> None:
    with pytest.raises(SystemExit):
        canary.report("qa", "failed", "u", "o/r")


@pytest.mark.unit
def test_gh_and_ensure_label_shell_out_to_gh(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[list[str], bool]] = []

    class _Done:
        stdout = "[]"

    def fake_run(args: list[str], **kwargs: object) -> _Done:
        calls.append((args, bool(kwargs.get("check"))))
        return _Done()

    monkeypatch.setattr(canary.subprocess, "run", fake_run)
    assert canary._gh(["issue", "list"]) == "[]"
    canary.ensure_label("o/r")
    assert calls[0] == (["gh", "issue", "list"], True)
    label_args, checked = calls[1]
    assert label_args[:3] == ["gh", "label", "create"]
    assert canary.LABEL in label_args
    assert "--force" in label_args
    assert checked is False  # label create must stay idempotent / non-fatal


@pytest.mark.unit
def test_main_reads_env_and_prints_action(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    seen: dict[str, str] = {}

    def fake_report(host: str, state: str, run_url: str, repo: str) -> str:
        seen.update(host=host, state=state, run_url=run_url, repo=repo)
        return "did the thing"

    monkeypatch.setattr(canary, "report", fake_report)
    monkeypatch.setenv("HOST", "production")
    monkeypatch.setenv("RUN_URL", "https://run/9")
    monkeypatch.setenv("GITHUB_REPOSITORY", "o/r")
    assert canary.main(["--state", "passed"]) == 0
    assert seen == {
        "host": "production",
        "state": "passed",
        "run_url": "https://run/9",
        "repo": "o/r",
    }
    assert "did the thing" in capsys.readouterr().out
