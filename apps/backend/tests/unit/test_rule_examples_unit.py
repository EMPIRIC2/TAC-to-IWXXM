"""Rule catalog examples + source_name on GET /api/v1/lint-issue-catalog.

[Corpus: api] [Corpus: tests] [Corpus: product §F7] [Corpus: product §F15]
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.services import rule_examples
from src.services.rule_examples import (
    SOURCE_NAMES,
    example_fields,
    rule_example,
    source_name,
)

client = TestClient(app)
_NEW_FIELDS = ("example_pass", "example_pass_why", "example_fail", "example_fail_why", "source_name")


def test_source_name_known_unknown_and_missing() -> None:
    assert source_name("icao-annex-3") == "ICAO Annex 3"
    assert source_name(" WMO-782 ") == "WMO No. 782"
    assert source_name("live-eval") is None
    assert source_name("no-such-standard") is None
    assert source_name(None) is None
    assert source_name("") is None


def test_source_names_cover_every_catalog_source_id() -> None:
    body = client.get("/api/v1/lint-issue-catalog").json()
    ids = {row["source_id"] for row in body["issues"] if row["source_id"]}
    assert ids - set(SOURCE_NAMES) <= {"live-eval"}


def test_example_fields_for_unknown_code_are_none() -> None:
    assert rule_example("NO_SUCH_CODE") is None
    assert example_fields("NO_SUCH_CODE") == dict.fromkeys(_NEW_FIELDS[:4])


def test_example_fields_for_known_code() -> None:
    code = next(iter(rule_examples._load_examples()))
    fields = example_fields(code)
    assert all(isinstance(fields[key], str) and fields[key] for key in _NEW_FIELDS[:4])


def test_missing_examples_file_yields_no_examples(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(rule_examples, "_EXAMPLES_PATH", tmp_path / "absent.json")
    rule_examples._load_examples.cache_clear()
    try:
        assert rule_examples._load_examples() == {}
    finally:
        rule_examples._load_examples.cache_clear()


def test_examples_file_without_examples_key(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    path = tmp_path / "rule_examples.json"
    path.write_text(json.dumps({"schema_version": 1}), encoding="utf-8")
    monkeypatch.setattr(rule_examples, "_EXAMPLES_PATH", path)
    rule_examples._load_examples.cache_clear()
    try:
        assert rule_examples._load_examples() == {}
    finally:
        rule_examples._load_examples.cache_clear()


def test_catalog_rows_carry_additive_fields() -> None:
    response = client.get("/api/v1/lint-issue-catalog")
    assert response.status_code == 200
    rows = response.json()["issues"]
    assert rows
    for row in rows:
        assert set(_NEW_FIELDS) <= set(row)
        assert {"code", "severity", "message_template", "source_id", "source_access"} <= set(row)
    by_code = {row["code"]: row for row in rows}
    with_example = [row for row in rows if row["example_fail"]]
    assert with_example
    for row in with_example:
        assert row["family"] == "lint"
        assert all(row[key] for key in ("example_pass", "example_pass_why", "example_fail_why"))
    annex = next(row for row in rows if row["source_id"] == "icao-annex-3")
    assert annex["source_name"] == "ICAO Annex 3"
    iwxxm = [row for row in rows if row["family"] == "iwxxm"]
    assert iwxxm
    assert all(row["example_fail"] is None for row in iwxxm)
    assert by_code["XML_WELLFORMED"]["source_name"] == "WMO IWXXM"


def test_catalog_family_filter_keeps_examples() -> None:
    rows = client.get("/api/v1/lint-issue-catalog", params={"family": "lint"}).json()["issues"]
    assert any(row["example_fail"] for row in rows)
    assert any(row["example_fail"] is None for row in rows)
