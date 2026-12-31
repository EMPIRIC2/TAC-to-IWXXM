"""One stored report, and the JSON that the live map route returns."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import TypedDict


@dataclass(frozen=True)
class LiveMapReport:
    """One stored observation.

    Attributes
    ----------
    place_key : str
        Station or place id.
    product : str
        Layer id, such as metar.
    observed_at : datetime
        When the report was observed.
    tac : str
        Raw report text.
    latitude : float | None
        Latitude in degrees, when the feed sent one.
    longitude : float | None
        Longitude in degrees, when the feed sent one.
    geometry_kind : str
        ``point``, ``polygon``, ``line``, or ``circle``.
    coordinates : tuple[tuple[float, float], ...]
        Latitude, longitude pairs for a polygon or line.
    radius_m : float | None
        Circle radius in meters.
    iwxxm : str | None
        Stored translation, or None while pending or after failure.
    issues : tuple[str, ...]
        Lint or validation notes. Empty while translation is pending.
    translation_status : str
        ``pending``, ``ready``, or ``failed``.
    """

    place_key: str
    product: str
    observed_at: datetime
    tac: str
    latitude: float | None
    longitude: float | None
    geometry_kind: str = "point"
    coordinates: tuple[tuple[float, float], ...] = field(default_factory=tuple)
    radius_m: float | None = None
    iwxxm: str | None = None
    issues: tuple[str, ...] = ()
    translation_status: str = "pending"


class ReportJson(TypedDict):
    """JSON shape of one cached report."""

    observed_at: str
    tac: str
    iwxxm: str | None
    issues: list[str]
    received_at: str | None


class PlaceJson(TypedDict):
    """JSON shape of one place and its reports."""

    place_key: str
    product: str
    latitude: float
    longitude: float
    geometry: dict[str, object]
    reports: list[ReportJson]
