"""BUG-2026-10-04 - the live map scrolls upward and only draws continent chips.

The Live map must draw points and polygons, skip the region chips, and
must not let Leaflet auto-pan when a report opens. Hover may open the card.
Convert Results no longer hosts an embedded map tab.

Amended 2026-12-08: an opened popup is panned once, by ``centerPopup``, so
it sits in the middle of the map pane instead of being cut off at the top.

Amended 2026-12-18: the old Convert workbench (``FileConverter``, results
drawer, pane grid) was retired in UI redesign phase 2 (FR-085). The guard
now checks that the Convert page under ``convert/`` hosts no map.

Amended 2026-12-20: the Beta Live map page replaced ``DecodeVisualsPage`` in
UI redesign phase 4 (FR-090). Its map opens no popup, so nothing can pan it
upward; a station opens in the panel under the map instead.
"""

from __future__ import annotations

from pathlib import Path

_ROOT = Path(__file__).resolve().parents[3]
_FE = _ROOT / "apps/frontend/src"
_MAP = "\n".join(
    (
        (_FE / "app/components/LiveWorldMap.tsx").read_text(encoding="utf-8"),
        (_FE / "app/components/LiveWorldMapView.tsx").read_text(encoding="utf-8"),
        (_FE / "hooks/useLiveWorldMap.ts").read_text(encoding="utf-8"),
        (_FE / "utils/liveWorldMapHelpers.tsx").read_text(encoding="utf-8"),
    )
)
_STATION_POPUP = (_FE / "app/components/StationPopup.tsx").read_text(encoding="utf-8")
_CONVERT_DIR = _FE / "app/components/convert"
_CONVERTER = "\n".join(
    path.read_text(encoding="utf-8")
    for path in sorted(_CONVERT_DIR.glob("*.tsx"))
    if ".test." not in path.name
)
_MAP_DIR = _FE / "app/components/beta/map"
_PAGE = (_MAP_DIR / "LiveMapPage.tsx").read_text(encoding="utf-8")
_PAGE_MAP = (_MAP_DIR / "useLiveMapPageLeaflet.ts").read_text(encoding="utf-8")
# Retired in UI redesign phase 2 (FR-085) and phase 4 (FR-090).
_RETIRED = (
    _FE / "app/components/FileConverter.tsx",
    _FE / "utils/convertResultsDrawer.ts",
    _FE / "app/components/LiveConvertPaneGrid.tsx",
    _FE / "app/components/DecodeVisualsPage.tsx",
)


def test_bug_2026_10_04_map_draws_features_without_clusters_or_upward_pan() -> None:
    assert "clusterPlaces" not in _MAP
    assert "autoPan: false" in _MAP
    assert "keepInView: false" in _MAP
    assert "export function centerPopup" in _MAP
    assert _MAP.count("centerPopup(layer, map)") == 3
    assert "L.polygon" in _MAP
    assert "StationPopup" in _MAP
    assert "live-map-tac" in _STATION_POPUP
    assert "live-map-station" in _STATION_POPUP
    assert "decodeTac" not in _MAP
    assert "mouseover" in _MAP
    assert "onOpenPlace" in _MAP
    assert "onOpenPlace" in _PAGE
    assert "useLiveMapPageLeaflet(" in _PAGE
    assert "Popup" not in _PAGE_MAP
    assert "panBy" not in _PAGE_MAP
    assert _CONVERTER
    assert "LiveWorldMap" not in _CONVERTER
    assert "convert-weather-map" not in _CONVERTER
    assert "convert-results-tab-map" not in _CONVERTER
    assert "min-h-[100dvh]" not in _CONVERTER
    assert "min-h-[24rem]" in _MAP
    assert not [path for path in _RETIRED if path.exists()]
