"""Fail when the list of old ESLint cases grows against a base commit.

``config/tooling/eslint-suppressions.json`` counts old cases per file and rule.
ESLint checks the count of a file, but not who raised it, and not how long a
listed file has become. This check compares the list with the base commit:

- the total of each rule may not rise (so a moved file may take its cases along);
- a file listed for its length may not get longer;
- a listed file must exist.

Usage: ``python3 scripts/ci/check_eslint_suppressions.py --base origin/stage``
"""

from __future__ import annotations

import argparse
import json
import subprocess
from collections import Counter
from pathlib import Path

LIST_PATH = "config/tooling/eslint-suppressions.json"

Suppressions = dict[str, dict[str, dict[str, int]]]


def rule_totals(suppressions: Suppressions) -> Counter[str]:
    """Count the old cases of each rule over all files."""
    totals: Counter[str] = Counter()
    for rules in suppressions.values():
        for rule, entry in rules.items():
            totals[rule] += entry["count"]
    return totals


def read_at(root: Path, base: str, path: str) -> str | None:
    """Return the text of ``path`` at ``base``, or None when it is not there."""
    result = subprocess.run(
        ["git", "show", f"{base}:{path}"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout if result.returncode == 0 else None


def find_problems(root: Path, base: str) -> list[str]:
    """Compare the list in the working tree with the list at ``base``."""
    current: Suppressions = json.loads((root / LIST_PATH).read_text())
    problems = [
        f"{path}: listed, but the file does not exist"
        for path in current
        if not (root / path).is_file()
    ]
    base_list = read_at(root=root, base=base, path=LIST_PATH)
    if base_list is None:
        return problems
    before = rule_totals(json.loads(base_list))
    for rule, count in sorted(rule_totals(current).items()):
        if count > before[rule]:
            problems.append(f"{rule}: {before[rule]} old cases became {count}")
    for path, rules in current.items():
        old_text = read_at(root=root, base=base, path=path)
        if "max-lines" not in rules or old_text is None or not (root / path).is_file():
            continue
        old, new = (
            len(text.splitlines()) for text in (old_text, (root / path).read_text())
        )
        if new > old:
            problems.append(f"{path}: {old} lines became {new}; the limit is 300")
    return problems


def main() -> int:
    """Print the problems; exit 1 when there are any."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", f"{args.base}^{{commit}}"],
        cwd=args.root,
        check=True,
        stdout=subprocess.DEVNULL,
    )
    problems = find_problems(root=args.root, base=args.base)
    for problem in problems:
        print(problem)
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
