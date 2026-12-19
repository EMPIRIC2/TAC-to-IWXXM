"""Public Live feed read over the live-map evaluation snapshot (FR-090, D-027).

``GET /api/v1/live-feed`` lists reports from the latest 15-minute snapshot,
newest first. It starts no ingest and needs no sign-in.
[Corpus: api] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Query

from src.schemas.live_feed import LiveFeedResponse
from src.services.live_feed import FeedQuery, read_live_feed

router = APIRouter(prefix="/api/v1/live-feed", tags=["Live feed"])

FeedProduct = Literal["metar", "speci", "taf", "sigmet", "airmet", "vaa", "tca", "vona"]
FeedResultFilter = Literal["err", "warn", "late", "ok"]


@router.get(
    "",
    response_model=LiveFeedResponse,
    summary="Reports from the latest live-map snapshot",
    description=(
        "Reports from the last live-map evaluation snapshot (about every 15 minutes), "
        "newest first. The body says when the snapshot was made and whether it is stale."
    ),
)
def read_feed(
    q: Annotated[
        str,
        Query(
            max_length=32,
            pattern=r"^[A-Za-z0-9 ]*$",
            description="Station, place name or product. Letters, digits and spaces only.",
        ),
    ] = "",
    product: Annotated[FeedProduct | None, Query(description="One product.")] = None,
    result: Annotated[FeedResultFilter | None, Query(description="err, warn, late or ok.")] = None,
    station: Annotated[
        str | None,
        Query(pattern=r"^[A-Za-z][A-Za-z0-9]{3}$", description="ICAO location indicator."),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=200, description="Rows per page.")] = 50,
    offset: Annotated[int, Query(ge=0, le=500, description="Rows to skip.")] = 0,
) -> LiveFeedResponse:
    """Return one page of the Live feed.

    Parameters
    ----------
    q : str
        Case-insensitive search on station, place name and product.
    product : FeedProduct | None
        Product filter.
    result : FeedResultFilter | None
        Result filter; the tab counts ignore it.
    station : str | None
        Exact ICAO station.
    limit : int
        Rows per page (1 to 200).
    offset : int
        Rows to skip (0 to 500).

    Returns
    -------
    LiveFeedResponse
        Snapshot freshness, totals, tab counts and one page of rows.
    """
    query = FeedQuery(
        q=q.strip().lower(),
        product=product,
        result=result,
        station=station.upper() if station else None,
        limit=limit,
        offset=offset,
    )
    return LiveFeedResponse.model_validate(read_live_feed(query))
