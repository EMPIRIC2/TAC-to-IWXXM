"""TC-API-005: convert refuses a gzip file that is cut or damaged (FR-105).

[Corpus: fr FR-105] [Corpus: api] [Corpus: tests TC-API-005]
"""

from __future__ import annotations

import gzip

import pytest
from fastapi.testclient import TestClient
from src.api import app

GZIPPED = gzip.compress(b"METAR KJFK 081151Z 18008KT 9999 FEW040 22/14 Q1013=", mtime=0)

client = TestClient(app)


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("cut-header.tac.gz", GZIPPED[:5]),
        ("cut-data.tac.gz", GZIPPED[:14]),
        ("cut-checksum.tac.gz", GZIPPED[:-4]),
        ("bad-data.tac.gz", GZIPPED[:10] + b"\xff" * 20),
        ("bad-checksum.tac.gz", GZIPPED[:-8] + bytes(8)),
    ],
    ids=["cut-header", "cut-data", "cut-checksum", "bad-data", "bad-checksum"],
)
def test_tc_api_005_damaged_gzip_file(name: str, content: bytes) -> None:
    """A gzip file that is cut or damaged answers 400 and names the file."""
    response = client.post("/api/v1/convert", data={"product": "metar"}, files={"files": (name, content)})
    assert response.status_code == 400
    assert response.json()["code"] == "unreadable_file"
    assert name in response.json()["message"]
