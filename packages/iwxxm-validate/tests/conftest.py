"""Shared pytest hooks for the iwxxm-validate tests.

In CI a test must never skip because the Rust validator is missing: that
skip hides whether Schematron ran at all. Locally the skip stays, so the
suite still runs without a Rust toolchain.

[Corpus: tests] [Corpus: product §F13]
"""

from __future__ import annotations

import os
from collections.abc import Generator
from typing import Any

import pytest

_RUST_SKIP_MARK = "_rust not built"


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item: pytest.Item, call: pytest.CallInfo[None]) -> Generator[None, Any, None]:
    """Turn a "Rust validator not built" skip into a failure when ``CI`` is set."""
    del item, call
    outcome = yield
    report = outcome.get_result()
    if report.skipped and os.environ.get("CI") and _RUST_SKIP_MARK in str(report.longrepr):
        report.outcome = "failed"
        report.longrepr = f"Rust validator missing in CI (skip is not allowed): {report.longrepr}"
