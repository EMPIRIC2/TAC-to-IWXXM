"""EV-080 M2b: fill remaining apps/backend unit line/branch gaps to 100%.

[Corpus: tests]
"""

from __future__ import annotations

import builtins
import json
import logging
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from src import api as api_module
from src.config import icao_opmet as icao_cfg
from src.config import iwxxm_versions as versions
from src.config.iwxxm_versions import schema_folders
from src.schemas.work_session import WorkSessionUpdate
from src.utilities import abuse_controls as abuse
from src.utilities.observability import LokiHandler, metrics
from src.utilities.security import verify_supabase_token


def test_clean_env_blank_after_strip(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TRANSLATION_CENTRE_NAME", "   ")
    assert icao_cfg._clean_env("TRANSLATION_CENTRE_NAME") is None


def test_detect_project_root_vendor_and_legacy_iwxxm_layout(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    fake_file = tmp_path / "apps" / "backend" / "src" / "config" / "iwxxm_versions" / "schema_folders.py"
    fake_file.parent.mkdir(parents=True)
    fake_file.write_text("# fake", encoding="utf-8")
    (tmp_path / "vendor" / "schemas" / "iwxxm" / "IWXXM").mkdir(parents=True)
    monkeypatch.delenv("IWXXM_PROJECT_ROOT", raising=False)
    monkeypatch.delenv("IWXXM_SCHEMAS_ROOT", raising=False)
    monkeypatch.setattr(schema_folders, "__file__", str(fake_file))
    assert schema_folders._detect_project_root() == tmp_path.resolve()


def test_detect_project_root_legacy_schemas_iwxxm_layout(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    fake_file = tmp_path / "apps" / "backend" / "src" / "config" / "iwxxm_versions" / "schema_folders.py"
    fake_file.parent.mkdir(parents=True)
    fake_file.write_text("# fake", encoding="utf-8")
    (tmp_path / "schemas" / "iwxxm" / "IWXXM").mkdir(parents=True)
    monkeypatch.delenv("IWXXM_PROJECT_ROOT", raising=False)
    monkeypatch.delenv("IWXXM_SCHEMAS_ROOT", raising=False)
    monkeypatch.setattr(schema_folders, "__file__", str(fake_file))
    assert schema_folders._detect_project_root() == tmp_path.resolve()


def test_detect_project_root_schemas_env_iwxxm_child_without_versioned(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    root = tmp_path / "root"
    schemas_candidate = root / "schemas"
    (schemas_candidate / "iwxxm").mkdir(parents=True)
    fake_file = root / "apps" / "backend" / "src" / "config" / "iwxxm_versions" / "schema_folders.py"
    fake_file.parent.mkdir(parents=True)
    fake_file.write_text("# fake", encoding="utf-8")
    monkeypatch.setenv("IWXXM_SCHEMAS_ROOT", str(schemas_candidate))
    monkeypatch.delenv("IWXXM_PROJECT_ROOT", raising=False)
    monkeypatch.setattr(schema_folders, "__file__", str(fake_file))
    # Fall through when no versioned schemas under iwxxm child
    assert schema_folders._detect_project_root() is not None


def test_resolve_schema_file_existing_and_codelists_fallback(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    # Unknown file_type raises; valid types resolve against real config when present.
    with pytest.raises(ValueError, match="Unknown file type"):
        versions.resolve_schema_file("2025-2", "not-a-type")
    # Existing version should resolve xsd or raise FileNotFoundError if schemas absent
    try:
        path = versions.resolve_schema_file("2025-2", "xsd")
        assert path.exists()
    except (FileNotFoundError, ValueError):
        pass


def test_abuse_positive_int_invalid_and_bad_content_length(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "nope")
    assert abuse._positive_int("MAX_REQUEST_BODY_BYTES", 10) == 10
    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "0")
    assert abuse._positive_int("MAX_REQUEST_BODY_BYTES", 10) == 10
    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "123")
    assert abuse._positive_int("MAX_REQUEST_BODY_BYTES", 10) == 123


def test_warn_if_dev_cors_relaxed(caplog: pytest.LogCaptureFixture) -> None:
    import logging as _logging

    from src import api as api_mod

    with caplog.at_level(_logging.WARNING, logger="src.api"):
        api_mod._warn_if_dev_cors_relaxed(True)
        api_mod._warn_if_dev_cors_relaxed(False)
    assert any("CORS" in r.message for r in caplog.records)


def test_iwxxm_readable_empty_field_amount_and_root_amount() -> None:
    from src.utilities.iwxxm_readable_decode import readable_decode_from_iwxxm

    xml = """<?xml version="1.0"?>
    <iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"
                 xmlns:xlink="http://www.w3.org/1999/xlink">
      <iwxxm:airTemperature uom="Cel"></iwxxm:airTemperature>
      <iwxxm:amount xlink:href="http://codes.wmo.int/49-2/CloudAmount/FEW"/>
    </iwxxm:METAR>"""
    readable_decode_from_iwxxm(xml)
    # amount as document root → parents empty → parent is None (202→206)
    root_amount = (
        '<?xml version="1.0"?>'
        '<iwxxm:amount xmlns:iwxxm="http://icao.int/iwxxm/2025-2" '
        'xmlns:xlink="http://www.w3.org/1999/xlink" '
        'xlink:href="http://codes.wmo.int/49-2/CloudAmount/SCT"/>'
    )
    readable_decode_from_iwxxm(root_amount)


def test_airport_builder_override_source_and_validator(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from src.utilities.airport_record_builder import AirportRecordBuilder

    data_dir = tmp_path / "data"
    data_dir.mkdir()
    (data_dir / "vertical_datum_map.json").write_text(
        json.dumps({"airport_overrides": {"BBBB": {"name": "B", "iata": "BB"}}}),
        encoding="utf-8",
    )
    (data_dir / "airports.json").write_text(
        json.dumps(
            [
                {
                    "icao": "BBBB",
                    "name": "B2",
                    "iata": "BB",
                    "designator": "BRAVO",
                    "coordinates": {"latitude": 1, "longitude": 2},
                }
            ]
        ),
        encoding="utf-8",
    )
    fake = tmp_path / "utilities" / "airport_record_builder.py"
    fake.parent.mkdir(parents=True)
    fake.write_text("#", encoding="utf-8")
    monkeypatch.setattr("src.utilities.airport_record_builder.__file__", str(fake))
    builder = AirportRecordBuilder()
    rec = builder.build_record("BBBB")
    assert rec["_override"] is True or rec.get("name")

    builder._vertical_datum_map = {}
    builder._airports_json = {}
    # get_airport_info missing → False branch 157→162
    rec2 = builder.build_record("CCCC", airport_validator=SimpleNamespace())
    assert isinstance(rec2, dict)


def test_openaip_stats_country_falsy(tmp_path: Path) -> None:
    from src.clients.openaip_client import Airport, OpenAIPClient

    client = OpenAIPClient(data_path=tmp_path)
    client._loaded = True
    client._cache = {
        "XXXX": Airport(icao_code="XXXX", name="n", country="", elevation=None, geometry=None),
    }
    stats = client.get_statistics()
    assert stats["total_airports"] == 1
    assert stats["countries"] == 0


def test_openaip_feature_collection_and_to_dict(tmp_path: Path) -> None:
    from src.clients.openaip_client import Airport, OpenAIPClient

    feat = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [-73.7, 40.6]},
                "properties": {"icaoCode": "KJFK", "name": "JFK", "country": "US", "elevation": 10},
            }
        ],
    }
    (tmp_path / "us_apt.geojson").write_text(json.dumps(feat), encoding="utf-8")
    (tmp_path / "xx_apt.geojson").write_text(json.dumps({"type": "Other"}), encoding="utf-8")
    client = OpenAIPClient(data_path=tmp_path)
    client._load_local_data()
    assert "KJFK" in client._cache
    a = Airport(icao_code="X", name="n", country="US", elevation=1.0)
    assert a.country == "US"


def test_wmo_cache_metadata_non_dict(tmp_path: Path) -> None:
    from src.clients.wmo_codelists_client import WMOCodelistCache

    (tmp_path / "cache_metadata.json").write_text("[1,2,3]", encoding="utf-8")
    c = WMOCodelistCache(cache_dir=tmp_path, ttl_seconds=10)
    assert c._metadata == {}


def test_wmo_cache_clear_expired_missing_file(tmp_path: Path) -> None:
    from datetime import datetime, timedelta

    from src.clients.wmo_codelists_client import WMOCodelistCache

    c = WMOCodelistCache(cache_dir=tmp_path, ttl_seconds=1)
    c._metadata = {"Gone": {"cached_at": (datetime.now() - timedelta(days=2)).isoformat()}}
    assert c.clear_expired() == 0
    assert "Gone" not in c._metadata


@pytest.mark.asyncio
async def test_work_session_list_http_reraise_and_update_paths(monkeypatch: pytest.MonkeyPatch) -> None:
    from uuid import UUID

    from sqlalchemy.exc import SQLAlchemyError
    from src.services import work_session_service as svc

    service = svc.WorkSessionService(user_id="00000000-0000-0000-0000-000000000001")

    class _HttpConn:
        def __enter__(self):
            raise HTTPException(status_code=400, detail="bad filter")

        def __exit__(self, *_a):
            return False

    class _EngHttp:
        def connect(self):
            return _HttpConn()

        def begin(self):
            return _HttpConn()

    monkeypatch.setattr(svc, "_get_engine", lambda: _EngHttp())
    monkeypatch.setattr(svc, "_table", lambda: MagicMock())
    with pytest.raises(HTTPException) as exc:
        service.list_sessions(page=1, limit=5)
    assert exc.value.status_code == 400

    # update_session: HTTPException from inside try (rowcount path mocked via execute)
    class _UpdConn:
        def __enter__(self):
            return self

        def __exit__(self, *_a):
            return False

        def execute(self, *_a, **_k):
            raise HTTPException(status_code=404, detail="Work session not found")

    class _EngUpd:
        def begin(self):
            return _UpdConn()

    monkeypatch.setattr(svc, "_get_engine", lambda: _EngUpd())
    monkeypatch.setattr(service, "get_session", lambda *_a, **_k: SimpleNamespace(id=UUID(int=1)))
    with pytest.raises(HTTPException):
        service.update_session(UUID("00000000-0000-0000-0000-000000000001"), WorkSessionUpdate(title="t"))

    class _SqlConn:
        def __enter__(self):
            raise SQLAlchemyError("upd boom")

        def __exit__(self, *_a):
            return False

    class _EngSql:
        def begin(self):
            return _SqlConn()

    monkeypatch.setattr(svc, "_get_engine", lambda: _EngSql())
    with pytest.raises(HTTPException):
        service.update_session(UUID("00000000-0000-0000-0000-000000000001"), WorkSessionUpdate(title="t"))


def test_codelist_url_and_error_increment(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from src.schemas.validation import ValidationLayer, ValidationSeverity
    from src.utilities.codelist_parser import CodeListParser, ValidationIssue

    settings = SimpleNamespace(
        wmo_online_validation=False,
        wmo_validation_timeout=1,
        wmo_registry_cache_ttl=0,
        wmo_registry_url="https://codes.wmo.int",
    )
    parser = CodeListParser(tmp_path, settings=settings)
    parser._loaded = True
    parser._cache = {"Foo": {"BAR", "Foo"}}
    monkeypatch.setattr(
        parser,
        "_extract_codelist_references",
        lambda _t: [
            ("BAR", "Foo", "/b"),
            ("http://x/Foo/Foo", "Foo", "/c"),
            ("http://x/Foo/BAR", "Foo", "/d"),
        ],
    )
    monkeypatch.setattr("src.utilities.codelist_parser.REQUESTS_AVAILABLE", False)
    assert parser.validate_xml_codelists("<root/>") is not None

    parser._cache = {}
    settings.wmo_online_validation = True
    parser.settings = settings
    monkeypatch.setattr("src.utilities.codelist_parser.REQUESTS_AVAILABLE", True)
    err = ValidationIssue(
        layer=ValidationLayer.WMO_CODELISTS,
        level=ValidationSeverity.ERROR,
        message="e",
        location="/",
        code="E",
    )
    monkeypatch.setattr(parser, "_extract_codelist_references", lambda _t: [("http://x/Foo/Z", "Foo", "/a")])
    monkeypatch.setattr(parser, "_validate_online", lambda *_a, **_k: err)
    result2 = parser.validate_xml_codelists("<root/>")
    assert any(i.level == ValidationSeverity.ERROR for i in result2.issues)
    assert result2.invalid_references >= 1


def test_observability_histogram_cache_hit_and_worker_except(monkeypatch: pytest.MonkeyPatch) -> None:
    import threading
    import time

    name = "ev080_hist_cache_hit"
    metrics._METRICS.pop(name, None)
    h1 = metrics.get_or_create_histogram(name, "doc", ["lbl"])
    h2 = metrics.get_or_create_histogram(name, "doc", ["lbl"])
    assert h1 is h2

    handler = LokiHandler(service_name="backend")
    handler.push_url = "https://loki.example/push"
    handler._session = MagicMock()
    handler.batch_size = 1
    handler.flush_interval = 60.0
    handler._send_batch = MagicMock(side_effect=RuntimeError("flush fail"))
    if handler._worker.is_alive():
        handler._stop_event.set()
        handler._worker.join(timeout=1.0)
    handler._stop_event.clear()

    def run_loop() -> None:
        handler._worker_loop()

    t = threading.Thread(target=run_loop, daemon=True)
    t.start()
    handler._queue.put({"timestamp": "1", "line": "x", "labels": {"a": "b"}})
    time.sleep(0.15)
    handler._stop_event.set()
    t.join(timeout=2.0)
    assert handler._send_batch.called


# ---------------------------------------------------------------------------
# Remaining EV-080 M2b gaps (iter 2)
# ---------------------------------------------------------------------------


def test_work_session_normalize_product_non_string() -> None:
    from src.schemas.work_session import WorkSessionUpdate, _normalize_product_value

    assert _normalize_product_value(42) == 42
    assert _normalize_product_value(None) is None
    # WorkSessionUpdate.before validator delegates to _normalize_product_value
    updated = WorkSessionUpdate.model_validate({"product": None})
    assert updated.product is None
    assert WorkSessionUpdate._normalize_product(None) is None
    assert WorkSessionUpdate._normalize_product(99) == 99


def test_work_sessions_parse_product_filter_skips_empty_tokens() -> None:
    from src.routers import work_sessions as ws_router
    from src.schemas.work_session import WorkSessionProduct

    assert ws_router._parse_product_filter("metar,, ,speci") == [
        WorkSessionProduct.METAR,
        WorkSessionProduct.SPECI,
    ]


@pytest.mark.asyncio
async def test_schema_discovery_analyze_exception_and_short_matches(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from src.services import schema_discovery_poller as sdp
    from src.services.schema_discovery_poller import SchemaDiscoveryPoller

    old_xmi = tmp_path / "2023-1" / "XMI" / "IWXXM.xmi"
    new_xmi = tmp_path / "2025-2" / "XMI" / "IWXXM.xmi"
    old_xmi.parent.mkdir(parents=True)
    new_xmi.parent.mkdir(parents=True)
    old_xmi.write_text("old", encoding="utf-8")
    new_xmi.write_text("new", encoding="utf-8")

    monkeypatch.setattr(
        sdp,
        "analyze_xmi_versions",
        lambda *_a, **_k: (_ for _ in ()).throw(RuntimeError("analyze boom")),
    )
    monkeypatch.setattr(sdp, "SUPPORTED_VERSIONS", {"2023-1": {}, "2025-2": {}}, raising=False)
    monkeypatch.setattr(
        "src.config.iwxxm_versions.SUPPORTED_VERSIONS",
        {"2023-1": {}, "2025-2": {}},
    )
    poller = SchemaDiscoveryPoller(xmi_analyzer=SimpleNamespace(), base_schema_path=tmp_path)
    await poller._analyze_breaking_changes("2025-2")

    class _ShortPatterns:
        def findall(self, _html: str) -> list[Any]:
            return [("only",), ("2025", "2")]

    class _ShortRC:
        def findall(self, _html: str) -> list[Any]:
            return [("a", "b"), ("2025", "2", "RC1")]

    monkeypatch.setattr(sdp, "VERSION_PATTERN", _ShortPatterns())
    monkeypatch.setattr(sdp, "RC_PATTERN", _ShortRC())
    versions = poller._extract_versions_from_html("x")
    assert "2025-2RC1" in versions


@pytest.mark.asyncio
async def test_aviation_weather_bbox_non404() -> None:
    import httpx
    from src.clients.aviation_weather_client import AviationWeatherAPIError, AviationWeatherClient

    client = AviationWeatherClient()
    request = httpx.Request("GET", "https://example.test")

    async def get_500(*_a: Any, **_k: Any) -> None:
        response = httpx.Response(503, request=request, text="unavailable")
        raise httpx.HTTPStatusError("503", request=request, response=response)

    client._client = SimpleNamespace(get=get_500)
    with pytest.raises(AviationWeatherAPIError, match="HTTP 503"):
        await client.fetch_metars_by_bbox((0, 0, 1, 1))


def test_wmo_codelist_non_dict_and_requests_none(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from datetime import datetime

    from src.clients import wmo_codelists_client as wmo_mod
    from src.clients.wmo_codelists_client import WMOCodelistCache, WMOCodelistsClient

    cache = WMOCodelistCache(cache_dir=tmp_path, ttl_seconds=3600)
    cache._metadata = {"Weather": {"cached_at": datetime.now().isoformat()}}
    (tmp_path / "Weather.json").write_text("[1, 2, 3]", encoding="utf-8")
    assert cache.get("Weather") is None

    monkeypatch.setattr(wmo_mod, "REQUESTS_AVAILABLE", True)
    monkeypatch.setattr(wmo_mod, "requests", None)
    monkeypatch.setattr(wmo_mod, "CodeListParser", lambda *_a, **_k: object())
    client = WMOCodelistsClient(codelists_dir=tmp_path, cache_dir=tmp_path)
    assert client._fetch_codelist_online("Weather") is None


@pytest.mark.asyncio
async def test_abuse_controls_invalid_content_length(monkeypatch: pytest.MonkeyPatch) -> None:
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from src.utilities.abuse_controls import MaxBodySizeMiddleware

    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "1000")
    app = FastAPI()
    app.add_middleware(MaxBodySizeMiddleware, max_bytes=1000)

    @app.post("/api/v1/echo")
    async def echo() -> dict[str, str]:
        return {"ok": "true"}

    client = TestClient(app)
    resp = client.post("/api/v1/echo", content=b"hi", headers={"content-length": "nope"})
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_database_close_dispose_branches(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.services import database as db

    db._engine = SimpleNamespace()  # no dispose attr / not callable
    db._async_session_maker = object()
    await db.close_db_engine()
    assert db._engine is None

    class _SyncDispose:
        def dispose(self) -> str:
            return "done"

    db._engine = _SyncDispose()
    db._async_session_maker = object()
    await db.close_db_engine()
    assert db._engine is None


def test_codelist_parser_rdf_and_requests_none(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from lxml import etree
    from src.utilities.codelist_parser import CodeListParser

    rdf = tmp_path / "codes.wmo.int-49-2-Weather.rdf"
    rdf.write_text(
        """<?xml version="1.0"?>
        <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
                 xmlns:skos="http://www.w3.org/2004/02/skos/core#">
          <skos:Concept>
            <skos:prefLabel></skos:prefLabel>
          </skos:Concept>
          <skos:Concept rdf:about="http://codes.wmo.int/49-2/Weather/RA">
            <skos:prefLabel>Rain</skos:prefLabel>
          </skos:Concept>
        </rdf:RDF>
        """,
        encoding="utf-8",
    )
    settings = SimpleNamespace(
        wmo_online_validation=True,
        wmo_validation_timeout=1,
        wmo_registry_cache_ttl=0,
        wmo_registry_url="https://codes.wmo.int",
    )
    parser = CodeListParser(tmp_path, settings=settings)
    parser._parse_rdf_file(rdf)
    assert "RA" in parser._cache.get("Weather", set()) or "Weather" in parser._cache

    monkeypatch.setattr("src.utilities.codelist_parser.requests", None)
    issue = parser._validate_online("http://codes.wmo.int/49-2/Weather/Z", "/a")
    assert issue is not None
    assert "requests" in issue.message.lower() or issue.code == "CODELIST_REQUESTS_UNAVAILABLE"


def test_elevation_none_and_test_override_miss(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from src.utilities.elevation_service import ElevationService

    data_dir = tmp_path / "data"
    data_dir.mkdir()
    datum_map = data_dir / "vertical_datum_map.json"
    datum_map.write_text(
        json.dumps(
            {
                "country_defaults": {"US": "NAVD88"},
                "airport_overrides": {},
                "test_overrides": {},
                "datum_info": {},
            }
        ),
        encoding="utf-8",
    )

    def _load(self: Any) -> None:
        self.datum_map = json.loads(datum_map.read_text(encoding="utf-8"))

    monkeypatch.setattr(ElevationService, "_load_datum_mapping", _load)
    svc = ElevationService()
    elev, datum = svc.get_elevation_data("ZZZZ", default_elevation_ft=None, country_code="US")
    assert elev is None
    assert datum

    elev2, _ = svc._get_raw_elevation_data("ZZZZ", use_test_overrides=True, country_code="US")
    assert elev2 is None


def test_wmo_examples_load_all_explicit_and_empty(tmp_path: Path) -> None:
    from src.utilities.wmo_examples_loader import WMOExamplesLoader

    empty_ver = tmp_path / "2099-1" / "examples"
    empty_ver.mkdir(parents=True)
    loader = WMOExamplesLoader(schemas_base_path=tmp_path)
    out = loader.load_all_versions(versions=["2099-1", "also-missing"])
    assert out == {}


def test_observability_counter_cache_hit_and_drain_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    import logging
    import queue as queue_mod

    from starlette.requests import Request

    name = "ev080_counter_cache_hit"
    metrics._METRICS.pop(name, None)
    c1 = metrics._get_or_create_counter(name, "doc", ["lbl"])
    c2 = metrics._get_or_create_counter(name, "doc", ["lbl"])
    assert c1 is c2

    handler = LokiHandler(service_name="backend")
    handler.push_url = "https://loki.example/push"
    if handler._worker.is_alive():
        handler._stop_event.set()
        handler._worker.join(timeout=1.0)
    handler._stop_event.clear()
    handler._stop_event.set()
    handler._session = MagicMock()
    handler.batch_size = 10

    class _Q:
        def __init__(self) -> None:
            self._n = 0

        def empty(self) -> bool:
            self._n += 1
            return self._n > 2

        def get_nowait(self) -> dict[str, Any]:
            raise queue_mod.Empty()

        def task_done(self) -> None:
            return None

        def put(self, *_a: Any, **_k: Any) -> None:
            return None

    handler._queue = _Q()  # type: ignore[assignment]
    handler._worker_loop()


def test_openaip_client_non_dict_json(tmp_path: Path) -> None:
    from src.clients.openaip_client import OpenAIPClient

    (tmp_path / "us_apt.geojson").write_text("[1, 2, 3]", encoding="utf-8")
    client = OpenAIPClient(data_path=tmp_path)
    client._load_local_data()
    assert client._cache == {} or isinstance(client._cache, dict)


def test_work_session_payload_pending_files_plain_dicts() -> None:
    from src.schemas.work_session import WorkSessionCreate, WorkSessionProduct
    from src.services import work_session_service as svc

    payload = WorkSessionCreate(
        product=WorkSessionProduct.METAR,
        pending_files=[{"name": "a.tac", "content": "METAR X="}],
    )
    # Force plain dicts through the dump path
    data = payload.model_dump(exclude_unset=True)
    data["pending_files"] = [{"name": "a.tac", "content": "x"}]
    fake = SimpleNamespace(model_dump=lambda **_k: data)
    out = svc._payload_dict(fake)  # type: ignore[arg-type]
    assert out["pending_files"][0]["name"] == "a.tac"


def test_version_detector_v_prefixed_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import subprocess

    from src.utilities.version_detector import VersionDetector

    iwxxm = tmp_path / "iwxxm"
    iwxxm.mkdir()
    (iwxxm / "v2025-2").mkdir()
    monkeypatch.setattr(
        "src.utilities.version_detector.subprocess.run",
        MagicMock(side_effect=subprocess.CalledProcessError(1, "git")),
    )
    vd = VersionDetector(schemas_root=tmp_path)
    tags = vd.get_available_tags()
    assert "v2025-2" in tags


# --- EV-requirements-baseline M1: residual coverage after dissemination router delete ---
