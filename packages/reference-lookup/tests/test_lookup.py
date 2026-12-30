"""Lookup tests use a copied OurAirports fixture or the files of the package.

[Corpus: tests TC-SPEED-001 TC-SPEED-002]
"""

from __future__ import annotations

import socket
from collections.abc import Iterator
from pathlib import Path

import pytest
import reference_lookup.lookup as lookup_mod
import reference_lookup.pytest_plugin as plugin
from reference_lookup import SourceUnavailable, lookup_coordinate, set_coordinate_source
from reference_lookup.lookup import CsvCoordinateSource, ShippedSource

FIXTURES = Path(__file__).resolve().parent / "fixtures"
NAVAIDS = (FIXTURES / "navaids.csv").read_text(encoding="utf-8")
AIRPORTS = (FIXTURES / "airports.csv").read_text(encoding="utf-8")


def _fixture_source() -> CsvCoordinateSource:
    return CsvCoordinateSource(NAVAIDS, AIRPORTS)


def test_fixture_resolves_srq_and_ksrq() -> None:
    source = _fixture_source()
    lat, lon = source.lookup("srq")
    assert lat == pytest.approx(27.39780044555664)
    assert lon == pytest.approx(-82.5542984008789)
    airport_lat, airport_lon = source.lookup("KSRQ")
    assert airport_lat == pytest.approx(27.394631)
    assert airport_lon == pytest.approx(-82.554359)


def test_ambiguous_ident_is_unavailable() -> None:
    source = _fixture_source()
    with pytest.raises(SourceUnavailable):
        source.lookup("AAL")


def test_missing_and_bad_shape_are_unavailable() -> None:
    source = _fixture_source()
    with pytest.raises(SourceUnavailable):
        source.lookup("ZZZ")
    with pytest.raises(SourceUnavailable):
        source.lookup("SR")
    with pytest.raises(SourceUnavailable):
        source.lookup("SRQ-")


def test_blank_ident_and_empty_coordinate_are_skipped() -> None:
    navaids = "ident,latitude_deg,longitude_deg\n,1,2\nEMP,,\n"
    airports = "ident,latitude_deg,longitude_deg\n"
    source = CsvCoordinateSource(navaids, airports)
    with pytest.raises(SourceUnavailable):
        source.lookup("EMP")


def test_bad_coordinate_and_missing_columns() -> None:
    with pytest.raises(SourceUnavailable):
        CsvCoordinateSource("ident,latitude_deg,longitude_deg\nABC,nope,1\n", "ident,latitude_deg,longitude_deg\n")
    with pytest.raises(SourceUnavailable):
        CsvCoordinateSource("name\n", "ident,latitude_deg,longitude_deg\n")


def test_pytest_default_is_closed() -> None:
    set_coordinate_source(None)
    with pytest.raises(SourceUnavailable):
        lookup_coordinate("SRQ")


def test_injected_source_and_unexpected_error() -> None:
    set_coordinate_source(_fixture_source())
    try:
        assert lookup_coordinate("SRQ")[0] == pytest.approx(27.39780044555664)
    finally:
        set_coordinate_source(None)

    class Boom:
        def lookup(self, ident: str) -> tuple[float, float]:
            raise RuntimeError(ident)

    set_coordinate_source(Boom())
    try:
        with pytest.raises(SourceUnavailable):
            lookup_coordinate("SRQ")
    finally:
        set_coordinate_source(None)


@pytest.fixture
def shipped(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Use the source of a deployed app, with every connection refused."""

    def refuse(*_args: object, **_kwargs: object) -> None:
        raise AssertionError("a lookup opened a connection")

    monkeypatch.setattr(socket, "socket", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)
    lookup_mod.shipped_index.cache_clear()
    set_coordinate_source(ShippedSource())
    yield
    set_coordinate_source(None)
    lookup_mod.shipped_index.cache_clear()


def test_a_deployed_app_uses_the_shipped_source(monkeypatch: pytest.MonkeyPatch) -> None:
    """TC-SPEED-001: outside pytest nothing else answers a lookup."""
    monkeypatch.delenv("PYTEST_CURRENT_TEST")
    assert isinstance(lookup_mod.current_source(), ShippedSource)


@pytest.mark.parametrize(
    ("ident", "lat", "lon"),
    [("SRQ", 27.3978, -82.554298), ("ABQ", 35.0438, -106.816), ("ksrq", 27.394631, -82.554359)],
)
@pytest.mark.usefixtures("shipped")
def test_shipped_locations_need_no_connection(ident: str, lat: float, lon: float) -> None:
    """TC-SPEED-001: the first lookup of a process reads the files in the package."""
    assert lookup_coordinate(ident) == pytest.approx((lat, lon), abs=1e-3)


@pytest.mark.usefixtures("shipped")
def test_a_beacon_reads_the_beacon_file_only_and_once(monkeypatch: pytest.MonkeyPatch) -> None:
    """TC-SPEED-001: a conversion never waits for the large airport file."""
    read: list[str] = []
    original = Path.read_text

    def spy(self: Path, *args: str, **kwargs: str) -> str:
        read.append(self.name)
        return original(self, *args, **kwargs)

    monkeypatch.setattr(Path, "read_text", spy)
    lookup_coordinate("SRQ")
    lookup_coordinate("ABQ")
    assert read == ["navaids.csv"]


@pytest.mark.parametrize("ident", ["AAL", "QQQ", "SR", "KS-Q"])
@pytest.mark.usefixtures("shipped")
def test_shipped_misses_are_unavailable(ident: str) -> None:
    """TC-SPEED-001: an ambiguous, unknown or malformed id still falls back to the table."""
    with pytest.raises(SourceUnavailable):
        lookup_coordinate(ident)


@pytest.mark.parametrize(("name", "length", "least"), [("navaids", 3, 5000), ("airports", 4, 35000)])
def test_shipped_files_are_complete_and_hold_only_what_is_used(name: str, length: int, least: int) -> None:
    """TC-SPEED-002: the shipped files are whole, sorted and small."""
    path = Path(lookup_mod.__file__).parent / "data" / f"{name}.csv"
    header, *rows = path.read_text(encoding="utf-8").splitlines()
    idents = [row.split(",")[0] for row in rows]
    assert header == "ident,latitude_deg,longitude_deg"
    assert {len(ident) for ident in idents} == {length}
    assert idents == sorted(idents)
    assert len(set(idents)) > least


def test_socket_guard_blocks_ourairports_and_allows_other_hosts(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(RuntimeError, match=r"unit test called davidmegginson\.github\.io"):
        socket.create_connection(("davidmegginson.github.io", 443))
    monkeypatch.setattr(plugin, "_original_create_connection", lambda *_args, **_kwargs: "ok")
    assert socket.create_connection(("example.com", 80)) == "ok"
    assert plugin._guarded_create_connection("example.com") == "ok"
