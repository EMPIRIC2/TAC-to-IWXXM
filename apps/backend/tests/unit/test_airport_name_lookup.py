"""TC-SPEED-005: station names come from the airport list of the app, never from a request.

[Corpus: product §F3] [Corpus: product §F9] [Corpus: tests TC-SPEED-005]
"""

from __future__ import annotations

import socket

import httpx
import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.services.airport_name_lookup import lookup_airport_name

client = TestClient(app)
KKCI = "WSNT01 KKCI 101200\nSIGA0A\nKZWY SIGMET ALFA 1 VALID 101200/101600 KKCI-\nNEW YORK OCEANIC FIR FRQ TS OBS AT 1200Z WI N3500 W07000 - N3400 W06500 - N3200 W06800 - N3500 W07000 TOP FL450 MOV E 15KT NC="


@pytest.fixture(autouse=True)
def _no_connection(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fail when a name lookup asks another server, as a deployed app with a key did."""

    def refuse(*_args: object, **_kwargs: object) -> None:
        raise AssertionError("a report asked another server")

    monkeypatch.setenv("OPENAIP_API_KEY", "test-key")
    monkeypatch.setattr(httpx, "get", refuse)
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)


@pytest.mark.parametrize(
    ("icao", "name"),
    [
        ("KJFK", "John F. Kennedy International Airport"),
        (" egll ", "London Heathrow Airport"),
        ("SBAT", "Piloto Osvaldo Marques Dias Airport"),
        ("CWDV", "Upsala"),
        ("KKCI", None),
        ("ZZ99", None),
        ("12", None),
        ("", None),
    ],
)
def test_name_of_a_station(icao: str, name: str | None) -> None:
    assert lookup_airport_name(icao) == name


@pytest.mark.parametrize(
    ("tac", "product", "said"),
    [
        (
            "METAR KJFK 081151Z 18008KT 9999 FEW040 22/14 Q1013=",
            "metar",
            "John F. Kennedy International Airport (KJFK)",
        ),
        (
            "TAF SBAT 081100Z 0812/0824 18008KT 9999 SCT040 TX33/0818Z TN23/0810Z=",
            "taf",
            "Piloto Osvaldo Marques Dias Airport (SBAT)",
        ),
        (KKCI, "sigmet", "KKCI"),
    ],
)
def test_every_route_answers_without_a_connection(tac: str, product: str, said: str) -> None:
    body = {"tac": tac, "product": product}
    decoded = client.post("/api/v1/decode-tac", json=body)
    assert decoded.status_code == 200
    assert said in decoded.text
    for route in ("lint-tac", "convert"):
        assert client.post(f"/api/v1/{route}", json=body).status_code == 200
