"""Unit tests for statistics service branch coverage."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from src.schemas.icao_opmet import TranslationStatus
from src.services import statistics as stats


class _Result:
    def __init__(self, first_row=None, all_rows=None):
        self._first = first_row
        self._all = all_rows or []

    def first(self):
        return self._first

    def all(self):
        return self._all


class _FakeSession:
    def __init__(self, results=None, commit_error: Exception | None = None):
        self._results = results or []
        self._idx = 0
        self.commit_error = commit_error
        self.added = []

    def add(self, record):
        self.added.append(record)

    async def commit(self):
        if self.commit_error:
            raise self.commit_error

    async def execute(self, _query):
        result = self._results[self._idx]
        self._idx += 1
        return result


class _Expr:
    def cast(self, _type):
        return self

    def label(self, _name):
        return self

    def within_group(self, _arg):
        return self

    def desc(self):
        return self


class _Column(_Expr):
    def __ge__(self, _other):
        return _Expr()

    def __lt__(self, _other):
        return _Expr()

    def __eq__(self, _other):
        return _Expr()

    def __ne__(self, _other):
        return _Expr()


class _Func:
    def count(self, _arg):
        return _Expr()

    def sum(self, _arg):
        return _Expr()

    def avg(self, _arg):
        return _Expr()

    def percentile_cont(self, _arg):
        return _Expr()


class _Query:
    def where(self, _arg):
        return self

    def group_by(self, *_args):
        return self

    def order_by(self, *_args):
        return self

    def limit(self, _arg):
        return self


def test_normalize_icao_code_valid_and_invalid_inputs():
    assert stats._normalize_icao_code("kjfk") == "KJFK"
    assert stats._normalize_icao_code("ZZ9Z") == "ZZ9Z"
    assert stats._normalize_icao_code("A") == "ZZZZ"
    assert stats._normalize_icao_code(None) == "ZZZZ"


@pytest.mark.asyncio
async def test_log_translation_returns_none_when_disabled(monkeypatch):
    monkeypatch.setattr(stats, "should_log_statistics", lambda: False)

    result = await stats.StatisticsService.log_translation(
        tac_message="METAR KJFK 010000Z",
        iwxxm_version="2025-2",
        icao_airport_code="KJFK",
        translation_status=TranslationStatus.SUCCESS,
        translation_duration_ms=100,
    )

    assert result is None


@pytest.mark.asyncio
async def test_log_translation_successful_insert_and_metric(monkeypatch):
    fake_session = _FakeSession()
    metric_calls = []

    @asynccontextmanager
    async def fake_get_db_session():
        yield fake_session

    monkeypatch.setattr(stats, "should_log_statistics", lambda: True)
    monkeypatch.setattr(stats, "get_db_session", fake_get_db_session)
    monkeypatch.setattr(stats, "get_icao_region", lambda _icao: "NAM")
    monkeypatch.setattr(stats, "record_translation_metric", lambda **kwargs: metric_calls.append(kwargs))

    translation_id = await stats.StatisticsService.log_translation(
        tac_message="METAR KJFK 010000Z",
        iwxxm_version="2025-2",
        icao_airport_code="KJFK",
        translation_status=TranslationStatus.SUCCESS,
        translation_duration_ms=120,
    )

    assert translation_id is not None
    assert len(fake_session.added) == 1
    assert metric_calls
    assert metric_calls[0]["status"] == "success"


@pytest.mark.asyncio
async def test_log_translation_record_creation_failure_returns_none(monkeypatch):
    def _raise_on_init(**_kwargs):
        raise RuntimeError("record creation failed")

    monkeypatch.setattr(stats, "should_log_statistics", lambda: True)
    monkeypatch.setattr(stats, "TranslationStatisticsModel", _raise_on_init)
    monkeypatch.setattr(stats, "get_icao_region", lambda _icao: "NAM")

    result = await stats.StatisticsService.log_translation(
        tac_message="METAR KJFK 010000Z",
        iwxxm_version="2025-2",
        icao_airport_code="KJFK",
        translation_status=TranslationStatus.SUCCESS,
        translation_duration_ms=120,
    )

    assert result is None


@pytest.mark.asyncio
async def test_log_translation_commit_failure_returns_none(monkeypatch):
    fake_session = _FakeSession(commit_error=RuntimeError("commit failed"))

    @asynccontextmanager
    async def fake_get_db_session():
        yield fake_session

    monkeypatch.setattr(stats, "should_log_statistics", lambda: True)
    monkeypatch.setattr(stats, "get_db_session", fake_get_db_session)
    monkeypatch.setattr(stats, "get_icao_region", lambda _icao: "NAM")

    result = await stats.StatisticsService.log_translation(
        tac_message="METAR KJFK 010000Z",
        iwxxm_version="2025-2",
        icao_airport_code="KJFK",
        translation_status=TranslationStatus.SUCCESS,
        translation_duration_ms=120,
    )

    assert result is None


@pytest.mark.asyncio
async def test_log_translation_invalid_icao_uses_fallback(monkeypatch):
    fake_session = _FakeSession()

    @asynccontextmanager
    async def fake_get_db_session():
        yield fake_session

    monkeypatch.setattr(stats, "should_log_statistics", lambda: True)
    monkeypatch.setattr(stats, "get_db_session", fake_get_db_session)
    monkeypatch.setattr(stats, "get_icao_region", lambda _icao: "NAM")

    await stats.StatisticsService.log_translation(
        tac_message="METAR XXXX 010000Z",
        iwxxm_version="2025-2",
        icao_airport_code="bad",
        translation_status=TranslationStatus.FAILED,
        translation_duration_ms=0,
    )

    assert fake_session.added[0].icao_airport_code == "ZZZZ"


@pytest.mark.asyncio
async def test_log_translation_region_value_error_defaults_to_nam(monkeypatch):
    fake_session = _FakeSession()
    metric_calls = []

    @asynccontextmanager
    async def fake_get_db_session():
        yield fake_session

    def _raise_value_error(_icao):
        raise ValueError("invalid code")

    monkeypatch.setattr(stats, "should_log_statistics", lambda: True)
    monkeypatch.setattr(stats, "get_db_session", fake_get_db_session)
    monkeypatch.setattr(stats, "get_icao_region", _raise_value_error)
    monkeypatch.setattr(stats, "record_translation_metric", lambda **kwargs: metric_calls.append(kwargs))

    translation_id = await stats.StatisticsService.log_translation(
        tac_message="METAR XXXX 010000Z",
        iwxxm_version="2025-2",
        icao_airport_code="XXXX",
        translation_status=TranslationStatus.SUCCESS,
        translation_duration_ms=75,
    )

    assert translation_id is not None
    assert metric_calls
    assert metric_calls[0]["icao_region"] == "NAM"


@pytest.mark.asyncio
async def test_log_translation_accepts_string_status(monkeypatch):
    fake_session = _FakeSession()
    metric_calls = []

    @asynccontextmanager
    async def fake_get_db_session():
        yield fake_session

    monkeypatch.setattr(stats, "should_log_statistics", lambda: True)
    monkeypatch.setattr(stats, "get_db_session", fake_get_db_session)
    monkeypatch.setattr(stats, "get_icao_region", lambda _icao: "EUR")
    monkeypatch.setattr(stats, "record_translation_metric", lambda **kwargs: metric_calls.append(kwargs))

    translation_id = await stats.StatisticsService.log_translation(
        tac_message="METAR EGLL 010000Z",
        iwxxm_version="2023-1",
        icao_airport_code="EGLL",
        translation_status="partial",
        translation_duration_ms=88,
    )

    assert translation_id is not None
    assert fake_session.added[0].translation_status == "partial"
    assert metric_calls[0]["status"] == "partial"


class _RaisingSession(_FakeSession):
    async def execute(self, _query):
        raise TypeError("SQLAlchemy cast(int) typing failure")
