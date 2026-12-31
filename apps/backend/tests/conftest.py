"""Pytest configuration for backend tests."""

import os
import sys
from collections.abc import Generator
from pathlib import Path
from typing import Any

import pytest

_TESTS_DIR = Path(__file__).parent
# These folders have their own CI jobs and skip rules.
_OWN_SKIP_RULES = {"unit", "contract", "live"}

# Add tests directory to path so we can import test_fixtures
sys.path.insert(0, str(Path(__file__).parent))

# Keep live-map eval cron off in unit/TestClient runs (avoids sync engine leaks).
os.environ.setdefault("LIVE_MAP_EVAL_INTERVAL_SEC", "0")
os.environ.setdefault("AWC_MAP_PROVIDER_REFRESH", "0")
# NFR-007 enforcement is covered by dedicated api-key tests; default off for
# the large convert/lint unit suite (set true in those tests).
os.environ.setdefault("API_KEY_REQUIRED", "false")
os.environ.setdefault("DEMO_API_KEY", "test-demo-api-key")

# Import all fixtures from test_fixtures to make them available globally
pytest_plugins = ["test_fixtures"]


def pytest_configure(config):
    """Configure pytest."""
    config.addinivalue_line(
        "markers",
        "live_api: tests that require internet connection to aviationweather.gov (use -m 'not live_api' to skip)",
    )
    config.addinivalue_line("markers", "smoke: quick smoke tests for CI/CD pipelines (~30 seconds)")
    config.addinivalue_line("markers", "e2e: end-to-end tests requiring real services (database, auth, etc.)")


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item: pytest.Item, call: pytest.CallInfo[None]) -> Generator[None, Any, None]:
    """Turn any skip in the integration folders into a failure when ``CI`` is set.

    A skip hides that a schema, the Rust validator or sample data is missing. Locally
    the skip stays. Expected failures (``xfail``) are not skips. [Corpus: tests]
    """
    del call
    outcome = yield
    report = outcome.get_result()
    if not (report.skipped and os.environ.get("CI")) or hasattr(report, "wasxfail"):
        return
    if "live_api" in item.keywords:
        # Live suites run against a deployed stack and skip by what that stack allows.
        return
    if item.path.relative_to(_TESTS_DIR).parts[0] not in _OWN_SKIP_RULES:
        report.outcome = "failed"
        report.longrepr = f"Skip is not allowed in CI: {report.longrepr}"


def _reset_rate_limits() -> None:
    """Reset the process limiter and the one the real app keeps (a test can replace the first)."""
    try:
        from src.utilities.abuse_controls import get_limiter

        get_limiter().reset()
        if api := sys.modules.get("src.api"):
            api.app.state.limiter.reset()
    except Exception:
        pass


@pytest.fixture(autouse=True)
def reset_abuse_rate_limiter():
    """Reset slowapi in-memory counters between tests (F21 public rate limits)."""
    _reset_rate_limits()
    yield
    _reset_rate_limits()


@pytest.fixture(autouse=True)
def check_live_api_tests(request):
    """Enable live_api tests by default, skip only if explicitly disabled.

    Set environment variable ENABLE_LIVE_API_TESTS=false to skip.
    Default behavior is to run these tests.
    """
    if "live_api" in request.keywords:
        enable_live_tests = os.getenv("ENABLE_LIVE_API_TESTS", "true").lower()
        if enable_live_tests == "false":
            pytest.skip("Live API tests disabled (ENABLE_LIVE_API_TESTS=false)")
