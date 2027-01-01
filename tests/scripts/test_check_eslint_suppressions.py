"""The list of old ESLint cases may only get shorter."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest
from scripts.ci.check_eslint_suppressions import LIST_PATH, find_problems, main


def _git(root: Path, *args: str) -> None:
    subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@example.test", *args],
        cwd=root,
        check=True,
        capture_output=True,
    )


def _write(root: Path, files: dict[str, int], rules: dict[str, dict[str, int]]) -> None:
    for name, lines in files.items():
        (root / name).write_text("x\n" * lines)
    path = root / LIST_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    listed = {
        name: {rule: {"count": count} for rule, count in counts.items()}
        for name, counts in rules.items()
    }
    path.write_text(json.dumps(listed))


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """A repository with one file of 400 lines on the list."""
    _git(tmp_path, "init", "-q")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "before the list")
    _git(tmp_path, "tag", "empty")
    _write(tmp_path, {"a.ts": 400, "b.ts": 10}, {"a.ts": {"max-lines": 1}})
    _git(tmp_path, "add", ".")
    _git(tmp_path, "-c", "commit.gpgsign=false", "commit", "-q", "-m", "list")
    return tmp_path


def test_unchanged_and_shorter_pass(repo: Path) -> None:
    assert find_problems(root=repo, base="HEAD") == []
    _write(repo, {"a.ts": 350}, {"a.ts": {"max-lines": 1}})
    assert find_problems(root=repo, base="HEAD") == []


def test_first_version_of_the_list_passes(repo: Path) -> None:
    assert find_problems(root=repo, base="empty") == []


def test_moved_file_takes_its_case_along(repo: Path) -> None:
    (repo / "a.ts").unlink()
    _write(repo, {"c.ts": 400}, {"c.ts": {"max-lines": 1}})
    assert find_problems(root=repo, base="HEAD") == []


def test_new_case_fails(repo: Path) -> None:
    _write(repo, {}, {"a.ts": {"max-lines": 1}, "b.ts": {"complexity": 1}})
    assert find_problems(root=repo, base="HEAD") == ["complexity: 0 old cases became 1"]


def test_longer_file_fails(repo: Path) -> None:
    _write(repo, {"a.ts": 401}, {"a.ts": {"max-lines": 1}})
    assert find_problems(root=repo, base="HEAD") == [
        "a.ts: 400 lines became 401; the limit is 300"
    ]


def test_missing_file_fails(repo: Path) -> None:
    (repo / "a.ts").unlink()
    assert find_problems(root=repo, base="HEAD") == [
        "a.ts: listed, but the file does not exist"
    ]


def test_command_prints_problems_and_sets_exit_code(
    repo: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr("sys.argv", ["check", "--base", "HEAD", "--root", str(repo)])
    assert main() == 0
    (repo / "a.ts").unlink()
    assert main() == 1
    assert "a.ts: listed, but the file does not exist" in capsys.readouterr().out


def test_unknown_base_is_an_error(repo: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sys.argv", ["check", "--base", "nope", "--root", str(repo)])
    with pytest.raises(subprocess.CalledProcessError):
        main()
