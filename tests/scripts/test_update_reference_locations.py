"""TC-SPEED-002: the script that refreshes the shipped beacon and airport locations."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest
import scripts.utilities.update_reference_locations as update

NAVAIDS = (
    '"id","ident","name","latitude_deg","longitude_deg","iso_country","type"\n'
    '2,"SRQ","Sarasota",27.39780044555664,-82.5542984008789,"US","VOR"\n'
    '1,"sju","San Juan",18.4,-66,"PR","VOR"\n'
    '3,"1A","Too short",1,2,"US","VOR"\n'
    '4,"EMP","No position",,,"US","VOR"\n'
    '5,"OKC","Okayama",34.671398,134.014999,"JP","VOR"\n'
    '6,"YQT","Thunder Bay",48.25,-89.4,"CA","VOR"\n'
    '7,"IOW","Iowa City",41.5,-91.6,"US","VOR"\n'
    '8,"IOW","Ottawa",45.3,-75.6,"CA","VOR"\n'
    '9,"ZZZ","Nicklebelt",55.8,-97.9,"CA","NDB"\n'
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
    """Also TC-SPEED-004: no foreign beacon, and a US beacon before a Canadian one."""
    assert update.update(tmp_path, _client()) == {"navaids": 4, "airports": 1}
    assert (tmp_path / "navaids.csv").read_text(encoding="utf-8") == (
        "ident,latitude_deg,longitude_deg\n"
        "IOW,41.5,-91.6\nSJU,18.4,-66\nSRQ,27.3978,-82.554298\nYQT,48.25,-89.4\n"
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
