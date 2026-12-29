"""FR-102: routes with no caller are gone, and nothing else changed.

TC-ROUTE-001 calls every removed route. TC-ROUTE-002 pins the full list of
operations, so a new route needs an edit here. [Corpus: fr FR-102] [Corpus: api]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src.api import app

REMOVED: dict[str, str] = {
    "/api/v1/convert-zip": "POST",
    "/api/v1/dissemination/contacts": "GET POST",
    "/api/v1/dissemination/contacts/{contact_id}": "DELETE PATCH",
    "/api/v1/dissemination/drafts": "GET POST",
    "/api/v1/dissemination/drafts/{draft_id}": "DELETE GET PATCH",
    "/api/v1/dissemination/heading": "POST",
    "/api/v1/dissemination/heading/check": "POST",
    "/api/v1/dissemination/station-defaults": "GET",
    "/api/v1/dissemination/station-defaults/{icao}": "DELETE PATCH",
    "/api/v1/dissemination/status": "GET",
    "/api/v1/eval/jobs": "GET POST",
    "/api/v1/eval/jobs/{job_id}": "GET",
    "/api/v1/eval/jobs/{job_id}/results": "GET",
    "/api/v1/exchange-admin/allowlist": "GET",
    "/api/v1/exchange-admin/invitation-group": "PUT",
    "/api/v1/exchange-admin/invitation-groups": "GET",
    "/api/v1/exchange-admin/prefs": "GET",
    "/api/v1/exchange-admin/prefs/national-remarks": "PUT",
    "/api/v1/exchange-admin/templates": "GET PUT",
    "/api/v1/ingest-collect": "POST",
    "/api/v1/ingest/mass": "POST",
    "/api/v1/live-map/eval/refresh": "POST",
    "/api/v1/live-map/metar/flight-categories": "GET",
    "/api/v1/live-map/providers/status": "GET",
    "/api/v1/live-map/stations/search": "GET",
    "/api/v1/live-map/stations/{icao}": "GET",
    "/api/v1/privacy/consent": "GET POST",
    "/api/v1/privacy/delete": "POST",
    "/api/v1/privacy/error-reports": "POST",
    "/api/v1/privacy/events": "POST",
    "/api/v1/privacy/export": "POST",
    "/api/v1/profiles/catalog": "GET",
    "/api/v1/profiles/conversion-templates": "GET POST",
    "/api/v1/profiles/conversion-templates/preview": "POST",
    "/api/v1/profiles/conversion-templates/{template_id}": "DELETE GET PATCH",
    "/api/v1/profiles/library-assets": "GET POST",
    "/api/v1/profiles/library-assets/preview-rule": "POST",
    "/api/v1/profiles/library-assets/validate-yaml": "POST",
    "/api/v1/profiles/library-assets/{asset_id}": "DELETE GET PATCH",
    "/api/v1/profiles/overlays": "GET POST",
    "/api/v1/profiles/overlays/{overlay_id}": "DELETE GET PATCH",
    "/api/v1/profiles/presets": "GET POST",
    "/api/v1/profiles/presets/{preset_id}": "DELETE GET PATCH",
    "/api/v1/profiles/rule-packs": "GET POST",
    "/api/v1/profiles/rule-packs/{pack_id}": "DELETE GET PATCH",
    "/api/v1/profiles/templates": "GET POST",
    "/api/v1/profiles/templates/{template_id}": "DELETE GET PATCH",
    "/api/v1/quality-metrics": "GET",
    "/api/v1/quality-metrics/{stem}": "GET",
    "/api/v1/schema-status": "GET",
    "/api/v1/station-health/metrics": "GET",
    "/api/v1/station-health/schedules/{icao}": "GET",
    "/api/v1/station-health/stations": "GET",
    "/api/v1/station-health/{icao}": "GET",
    "/api/v1/station-health/{icao}/series": "GET",
    "/api/v1/stations/{icao}": "GET",
    "/api/v1/translation/airport-region/{airport_code}": "GET",
    "/api/v1/translation/centre-info": "GET",
    "/api/v1/translation/health": "GET",
    "/api/v1/translation/statistics": "POST",
    "/api/v1/translation/statistics/by-region": "GET",
    "/api/v1/translation/statistics/recent": "GET",
    "/api/v1/validation/layers": "GET",
    "/api/v1/validation/validate": "POST",
    "/api/v1/validation/validate-multi": "POST",
    "/api/v1/wis2-setup": "DELETE GET PATCH",
    "/api/v1/work-sessions/{session_id}": "GET",
}

OPERATIONS: dict[str, str] = {
    "/api/v1/account": "DELETE",
    "/api/v1/api-keys": "POST",
    "/api/v1/api-keys/{key_id}": "DELETE",
    "/api/v1/code-name-dictionary": "GET",
    "/api/v1/convert": "POST",
    "/api/v1/convert-bulletin": "POST",
    "/api/v1/decode-tac": "POST",
    "/api/v1/lint-issue-catalog": "GET",
    "/api/v1/lint-tac": "POST",
    "/api/v1/live-check": "GET",
    "/api/v1/live-feed": "GET",
    "/api/v1/live-map": "GET",
    "/api/v1/live-map/eval": "GET",
    "/api/v1/rule-catalogs": "GET",
    "/api/v1/rule-hits": "GET",
    "/api/v1/selection-options": "GET",
    "/api/v1/station-health": "GET",
    "/api/v1/station-health/audit-report": "GET",
    "/api/v1/station-health/eval-benchmark": "GET",
    "/api/v1/station-health/incidents": "GET POST",
    "/api/v1/station-health/incidents/{incident_id}": "PATCH",
    "/api/v1/station-health/overview": "GET",
    "/api/v1/station-health/schedules": "GET",
    "/api/v1/station-health/schedules/{icao}": "DELETE PATCH",
    "/api/v1/validate": "POST",
    "/api/v1/versions": "GET",
    "/api/v1/work-sessions": "GET POST",
    "/api/v1/work-sessions/export": "GET",
    "/api/v1/work-sessions/import": "POST",
    "/api/v1/work-sessions/trash": "DELETE",
    "/api/v1/work-sessions/{session_id}": "DELETE PATCH",
    "/api/v1/work-sessions/{session_id}/restore": "POST",
    "/health": "GET",
}

# Another method on the same path still exists, so the server answers 405.
METHOD_ONLY = {"/api/v1/station-health/schedules/{icao}", "/api/v1/work-sessions/{session_id}"}


def _pairs(table: dict[str, str]) -> list[tuple[str, str]]:
    return [(method, path) for path, methods in table.items() for method in methods.split()]


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


@pytest.mark.parametrize(("method", "path"), _pairs(REMOVED))
def test_tc_route_001_removed_route_is_gone(client: TestClient, method: str, path: str) -> None:
    url = path.replace("{icao}", "TTPP").replace("{", "").replace("}", "")
    expected = 405 if path in METHOD_ONLY else 404
    assert client.request(method, url).status_code == expected


def test_tc_route_001_counts() -> None:
    assert len(_pairs(REMOVED)) == 96
    assert len(_pairs(OPERATIONS)) == 37


def test_tc_route_002_operation_list_is_exact() -> None:
    paths = app.openapi()["paths"]
    live = {(method.upper(), path) for path, item in paths.items() for method in item}
    assert live == set(_pairs(OPERATIONS))


def test_tc_route_002_convert_has_no_template_field() -> None:
    assert "conversion_template_id" not in str(app.openapi())
