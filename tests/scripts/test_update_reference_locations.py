"""TC-SPEED-002: the script that refreshes the shipped beacon and airport locations."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest
import scripts.utilities.update_reference_locations as update

NAVAIDS = (
    '"id","ident","name","latitude_deg","longitude_deg"\n'
    '2,"SRQ","Sarasota",27.39780044555664,-82.5542984008789\n'
    '1,"aal","Aalborg",57.1,9.9\n'
    '3,"1A","Too short",1,2\n'
    '4,"EMP","No position",,\n'
)
AIRPORTS = (
    '"id","ident","latitude_deg","longitude_deg"\n'
    '1,"KSRQ",27.394631,-82.554359\n2,"US-0001",1,2\n'
)


def _client(status: int = 200) -> httpx.Client:
    def answer(request: httpx.Request) -> httpx.Response:
        beacons = str(request.url) == update.SOURCES["navaids"][0]
        return httpx.Response(status, text=NAVAIDS if beacons else AIRPORTS)

    return httpx.Client(transport=httpx.MockTransport(answer))


@pytest.mark.unit
def test_keeps_only_the_ids_and_columns_that_the_lookup_reads(tmp_path: Path) -> None:
    assert update.update(tmp_path, _client()) == {"navaids": 2, "airports": 1}
    assert (tmp_path / "navaids.csv").read_text(encoding="utf-8") == (
        "ident,latitude_deg,longitude_deg\nAAL,57.1,9.9\nSRQ,27.3978,-82.554298\n"
    )
    assert (tmp_path / "airports.csv").read_text(encoding="utf-8") == (
        "ident,latitude_deg,longitude_deg\nKSRQ,27.394631,-82.554359\n"
    )


@pytest.mark.unit
def test_a_failed_download_changes_nothing(tmp_path: Path) -> None:
    (tmp_path / "navaids.csv").write_text("before", encoding="utf-8")
    with pytest.raises(httpx.HTTPStatusError):
        update.update(tmp_path, _client(500))
    assert [p.name for p in tmp_path.iterdir()] == ["navaids.csv"]
    assert (tmp_path / "navaids.csv").read_text(encoding="utf-8") == "before"


@pytest.mark.unit
def test_main_writes_into_the_package(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    seen: list[Path] = []

    def fake(folder: Path, client: httpx.Client) -> dict[str, int]:
        del client
        seen.append(folder)
        return {"navaids": 2}

    monkeypatch.setattr(update, "update", fake)
    assert update.main() == 0
    assert seen[0].is_dir()
    assert seen[0].parts[-3:] == ("src", "reference_lookup", "data")
    assert capsys.readouterr().out == "navaids: 2 locations\n"
