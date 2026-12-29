"""One router for the Live feed and Station health page APIs, so ``src/api.py``
includes them in one line.

[Corpus: api] [Corpus: tech-spec TR-13 TR-14]
"""

from __future__ import annotations

from fastapi import APIRouter

from src.routers.live_feed import router as live_feed_router
from src.routers.station_health_audit import router as station_health_audit_router
from src.routers.station_health_incidents import router as station_health_incidents_router
from src.routers.station_health_overview import router as station_health_overview_router
from src.routers.station_health_schedules import router as station_health_schedules_router

router = APIRouter()
router.include_router(live_feed_router)
router.include_router(station_health_overview_router)
router.include_router(station_health_audit_router)
router.include_router(station_health_schedules_router)
router.include_router(station_health_incidents_router)
