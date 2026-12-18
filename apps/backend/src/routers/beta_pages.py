"""One router for the Beta page APIs (Live feed, Station health additions,
Dissemination preparation, WIS2 setup), so ``src/api.py`` includes them in
one line and in the right order.

Station health routes with fixed paths (overview, schedules, incidents,
audit report) are added here and this router is included before
``station_health.router``, whose ``/station-health/{icao}`` would otherwise
capture them. [Corpus: api] [Corpus: tech-spec TR-13 TR-14 TR-15 TR-16]
"""

from __future__ import annotations

from fastapi import APIRouter

from src.routers.dissemination_prep import router as dissemination_prep_router
from src.routers.dissemination_prep_part2 import router as dissemination_drafts_router
from src.routers.live_feed import router as live_feed_router
from src.routers.station_health_audit import router as station_health_audit_router
from src.routers.station_health_incidents import router as station_health_incidents_router
from src.routers.station_health_overview import router as station_health_overview_router
from src.routers.station_health_schedules import router as station_health_schedules_router
from src.routers.wis2_setup import router as wis2_setup_router

router = APIRouter()
router.include_router(live_feed_router)
router.include_router(dissemination_prep_router)
router.include_router(dissemination_drafts_router)
router.include_router(wis2_setup_router)
router.include_router(station_health_overview_router)
router.include_router(station_health_audit_router)
router.include_router(station_health_schedules_router)
router.include_router(station_health_incidents_router)
