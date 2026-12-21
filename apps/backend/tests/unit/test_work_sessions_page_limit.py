"""``GET /api/v1/work-sessions`` caps ``page`` (Schemathesis: a huge page overflowed OFFSET)."""

from __future__ import annotations

from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token


def test_work_session_list_page_past_the_limit_answers_422() -> None:
    async def _claims() -> dict[str, str]:
        return {"sub": "00000000-0000-4000-8000-000000000001"}

    app.dependency_overrides[verify_supabase_token] = _claims
    try:
        response = TestClient(app).get("/api/v1/work-sessions?page=100001")
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 422
    assert response.json() == {"detail": "page must be at most 100000"}
