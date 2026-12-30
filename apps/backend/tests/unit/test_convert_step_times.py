"""TC-SPEED-003: a conversion tells how long each of its steps took.

[Corpus: tests TC-SPEED-003] [Corpus: api §convert]
"""

from __future__ import annotations

import asyncio
import re
import socket
from typing import Any

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.services import convert_reports

JFK = "METAR KJFK 081151Z 18008KT 9999 FEW040 22/14 Q1013="
SRQ = "YUDD SIGMET 6 VALID 101200/101600 YUSO-\nYUDD SHANLON FIR/UIR SEV ICE FCST FROM ABQ MOV NE 30KT NC="
STEPS = ["split", "lint", "checks", "convert", "statistics", "webhooks", "station_health"]

client = TestClient(app)


def _times(tac: str, product: str = "metar") -> dict[str, int]:
    """Convert and read the Server-Timing header."""
    response = client.post("/api/v1/convert", json={"tac": tac, "product": product})
    assert response.status_code == 200, response.text[:300]
    header = response.headers["server-timing"]
    return {name: int(ms) for name, ms in re.findall(r"(\w+);dur=(\d+)", header)}


def _count(step: str) -> float:
    """Read how many times a step was measured."""
    found = re.search(
        rf'^conversion_step_duration_seconds_count{{step="{step}"}} (\S+)$', client.get("/metrics").text, re.M
    )
    return float(found[1]) if found else 0.0


def test_the_answer_names_every_step_in_order() -> None:
    assert list(_times(JFK)) == STEPS


def test_the_slow_step_stands_out(monkeypatch: pytest.MonkeyPatch) -> None:
    async def slow(**_kwargs: Any) -> str:
        await asyncio.sleep(0.2)
        return "id"

    monkeypatch.setattr(convert_reports.statistics_service, "log_translation", slow)
    times = _times(JFK)
    assert times["statistics"] >= 190
    assert max(times, key=lambda name: times[name]) == "statistics"


def test_several_reports_add_up(monkeypatch: pytest.MonkeyPatch) -> None:
    async def slow(**_kwargs: Any) -> str:
        await asyncio.sleep(0.05)
        return "id"

    monkeypatch.setattr(convert_reports.statistics_service, "log_translation", slow)
    assert _times(f"{JFK}\n{JFK.replace('KJFK', 'KLGA')}")["statistics"] >= 95


def test_a_failed_write_is_still_measured(monkeypatch: pytest.MonkeyPatch) -> None:
    async def broken(**_kwargs: Any) -> str:
        raise RuntimeError("database is down")

    monkeypatch.setattr(convert_reports.statistics_service, "log_translation", broken)
    times = _times(JFK)
    assert "statistics" in times
    assert "webhooks" not in times


def test_metrics_count_each_step() -> None:
    before = _count("convert")
    _times(JFK)
    assert _count("convert") == before + 1


def test_first_beacon_sigmet_opens_no_connection(monkeypatch: pytest.MonkeyPatch) -> None:
    """TC-SPEED-001: the source of a deployed app answers from the shipped files."""
    from reference_lookup import set_coordinate_source
    from reference_lookup.lookup import ShippedSource

    def refuse(address: object, *_args: object, **_kwargs: object) -> None:
        raise AssertionError(f"a conversion connected to {address}")

    monkeypatch.setattr(socket, "create_connection", refuse)
    set_coordinate_source(ShippedSource())
    try:
        response = client.post("/api/v1/convert", json={"tac": SRQ, "product": "sigmet"})
    finally:
        set_coordinate_source(None)
    assert "35.0438 -106.8160" in response.json()["reports"][0]["iwxxm"]
