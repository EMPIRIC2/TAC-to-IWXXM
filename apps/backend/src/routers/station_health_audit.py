"""Public Station health audit report export (FR-097).

Mount this router before ``station_health.router`` so ``audit-report`` is not
captured by ``/station-health/{icao}``. [Corpus: api] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Query, Response

from src.services.station_health_audit import INCLUDES, MEASURES, build_audit_report
from src.services.station_health_audit_render import render_csv, render_pdf

router = APIRouter(prefix="/api/v1", tags=["Station health"])


def _parse_list(raw: str, allowed: tuple[str, ...], name: str) -> tuple[str, ...]:
    """
    Parse a comma list and keep the allowed order.

    Parameters
    ----------
    raw : str
        Comma-separated values.
    allowed : tuple[str, ...]
        Allowed values.
    name : str
        Parameter name for the error message.

    Returns
    -------
    tuple[str, ...]
        Chosen values in ``allowed`` order.

    Raises
    ------
    HTTPException
        422 when a value is not allowed.
    """
    chosen = {part.strip().lower() for part in raw.split(",") if part.strip()}
    unknown = chosen.difference(allowed)
    if unknown:
        raise HTTPException(status_code=422, detail=f"'{name}' accepts only: {', '.join(allowed)}")
    return tuple(item for item in allowed if item in chosen)


@router.get(
    "/station-health/audit-report",
    summary="Download the Station health audit report (CSV or PDF)",
    responses={200: {"content": {"text/csv": {}, "application/pdf": {}}}},
)
def get_audit_report(
    window: str = Query(default="30d", pattern=r"^(30d|90d)$", description="30d or 90d (the store keeps 90 days)"),
    format: str = Query(default="pdf", pattern=r"^(csv|pdf)$"),
    measures: str = Query(default="icao_opmet,wdqms", max_length=64),
    include: str = Query(default="metrics,below_target,incidents,definitions", max_length=96),
) -> Response:
    """
    Build and return the audit report as a file download.

    Parameters
    ----------
    window : str
        Period id, ``30d`` or ``90d`` (the store keeps 90 days).
    format : str
        ``csv`` or ``pdf``.
    measures : str
        Comma list of ``icao_opmet``, ``wdqms``, ``cmo``.
    include : str
        Comma list of ``metrics``, ``below_target``, ``incidents``, ``definitions``.

    Returns
    -------
    Response
        Attachment response.
    """
    chosen_measures = _parse_list(measures, MEASURES, "measures")
    chosen_include = _parse_list(include, INCLUDES, "include")
    now = datetime.now(UTC)
    report = build_audit_report(window, chosen_measures, chosen_include, now=now)
    filename = f"station-health-audit-{window}-{now:%Y%m%d}.{format}"
    headers = {"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"}
    if format == "csv":
        return Response(content=render_csv(report), media_type="text/csv; charset=utf-8", headers=headers)
    return Response(content=render_pdf(report), media_type="application/pdf", headers=headers)
