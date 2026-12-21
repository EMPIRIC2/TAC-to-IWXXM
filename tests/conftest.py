"""Root test fixtures for connectivity and workspace smoke tests."""

from __future__ import annotations

import os
from collections.abc import Generator
from typing import Any

import pytest

# NFR-007: dedicated api-key tests enable enforcement; keep root suites off.
os.environ.setdefault("API_KEY_REQUIRED", "false")
os.environ.setdefault("DEMO_API_KEY", "test-demo-api-key")

pytest_plugins: list[str] = []

_RUST_SKIP_MARK = "_rust not built"


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(
    item: pytest.Item, call: pytest.CallInfo[None]
) -> Generator[None, Any, None]:
    """Turn a "Rust validator not built" skip into a failure when ``CI`` is set.

    A skipped test hides whether Schematron ran at all. Locally the skip stays.
    [Corpus: tests] [Corpus: product §F13]
    """
    del item, call
    outcome = yield
    report = outcome.get_result()
    if (
        report.skipped
        and os.environ.get("CI")
        and _RUST_SKIP_MARK in str(report.longrepr)
    ):
        report.outcome = "failed"
        report.longrepr = (
            f"Rust validator missing in CI (skip is not allowed): {report.longrepr}"
        )
