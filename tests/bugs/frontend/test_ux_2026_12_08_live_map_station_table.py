"""UX-2026-12-08 - Live map: one-row control bar, stations table, warnings strip.

The Live map page folds its controls into one wrapping row, lists the
stations in view in a table under the canvas (plain-language METAR, TAF in
force, trend, agreement, next TAF), and shows active warnings under it. A
row click opens the station card on the map. The Health overlay grades the
rows and colours the ICAO chips by grade. The station card is a dense
2x4 key grid with mono METAR / TAF blocks, chips and one action row.

[Corpus: product §F37] [Corpus: ui-style] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

_ROOT = Path(__file__).resolve().parents[3]
_FE = _ROOT / "apps/frontend/src"
_VIEW = (_FE / "app/components/LiveWorldMapView.tsx").read_text(encoding="utf-8")
_CONTROLS = (_FE / "app/components/LiveWorldMapControls.tsx").read_text(
    encoding="utf-8"
)
_TABLE = (_FE / "app/components/LiveMapStationTable.tsx").read_text(encoding="utf-8")
_TABLE_HEADER = (_FE / "app/components/LiveMapStationTableHeader.tsx").read_text(
    encoding="utf-8"
)
_TABLE_UTILS = (_FE / "utils/liveMapStationTable.ts").read_text(encoding="utf-8")
_ROWS = (_FE / "utils/liveMapStationRows.ts").read_text(encoding="utf-8")
_WARNINGS = (_FE / "app/components/LiveMapActiveWarnings.tsx").read_text(
    encoding="utf-8"
)
_WARNINGS_UTILS = (_FE / "utils/liveMapActiveWarnings.ts").read_text(encoding="utf-8")
_HOOK = (_FE / "hooks/useLiveWorldMap.ts").read_text(encoding="utf-8")
_TABLE_DATA = (_FE / "hooks/useLiveMapStationTableData.ts").read_text(encoding="utf-8")
_GRADE = (_FE / "utils/liveMapHealthGrade.ts").read_text(encoding="utf-8")
_CHIP = (_FE / "utils/liveMapIcaoMarker.ts").read_text(encoding="utf-8")
_CARD = (_FE / "app/components/StationDrilldownPanel.tsx").read_text(encoding="utf-8")
_CARD_SUMMARY = (_FE / "app/components/StationDrilldownSummary.tsx").read_text(
    encoding="utf-8"
)
_E2E = (_ROOT / "apps/e2e/f37-live-map.e2e.spec.ts").read_text(encoding="utf-8")


def test_ux_2026_12_08_control_bar_is_one_wrapping_row() -> None:
    assert 'data-testid="live-map-control-bar"' in _CONTROLS
    assert '"flex flex-wrap items-center gap-2"' in _CONTROLS
    assert 'data-testid="live-map-mode-group"' in _CONTROLS
    assert 'data-testid="live-map-stations-area-layers"' in _CONTROLS
    assert 'data-testid="live-map-filter-active-reports"' in _CONTROLS
    assert 'data-testid="live-map-status"' in _CONTROLS
    assert "ml-auto" in _CONTROLS
    assert "<LiveWorldMapControls {...props} />" in _VIEW
    assert "METAR, SPECI, and TAF load at every station" not in _VIEW
    assert "{LIVE_MAP_NOTICE} {LIVE_MAP_ZOOM_HINT}" in _VIEW


def test_ux_2026_12_08_stations_table_columns_and_controls() -> None:
    for column in (
        "'ICAO'",
        "'Name'",
        "'METAR now · wx'",
        "'METAR now · cloud'",
        "'T / Td'",
        "'QNH'",
        "'Wind'",
        "'Vis'",
        "'Flags'",
        "'Age'",
        "'TREND (next 2 h)'",
        "'TAF in force now'",
        "'Agree'",
        "'Next TAF'",
    ):
        assert column in _TABLE_UTILS
    assert "LIVE_MAP_TABLE_GRADE = 'Grade ◐'" in _TABLE_UTILS
    assert "'Worst health first', overlayOnly: true" in _TABLE_UTILS
    assert 'data-testid="live-map-table-find"' in _TABLE_HEADER
    assert 'data-testid="live-map-table-sort"' in _TABLE_HEADER
    assert 'data-testid="live-map-table-product"' in _TABLE_HEADER
    assert 'data-testid="live-map-table-weather"' in _TABLE_HEADER
    assert 'data-testid="live-map-table-age"' in _TABLE_HEADER
    assert 'data-testid="live-map-table-health-overlay"' in _TABLE_HEADER
    assert "overflow-x-auto" in _TABLE
    assert "gridTemplateColumns: template" in _TABLE
    assert "font-bold text-red-600" in _TABLE


def test_ux_2026_12_08_row_click_opens_the_station_on_the_map() -> None:
    assert "onRowClick={openStation}" in _VIEW
    assert "const openStation = useCallback(" in _HOOK
    assert "pendingOpenRef.current = icao;" in _HOOK
    assert "reveals.set(cluster.stationKey, () => reveal());" in _HOOK
    assert "LIVE_MAP_FLAG_SPECI = 'SPECI'" in _ROWS
    assert "LIVE_MAP_FLAG_CHANGE = 'TEMPO/BECMG'" in _ROWS
    assert "LIVE_MAP_FLAG_TAF_AMD = 'TAF AMD'" in _ROWS
    assert "LIVE_MAP_FLAG_NIL = 'NIL'" in _ROWS


def test_ux_2026_12_08_health_overlay_grades_rows_and_chips() -> None:
    assert "LIVE_MAP_HEALTH_CHUNK = 50" in _GRADE
    assert "LIVE_MAP_HEALTH_WINDOW = '6h'" in _GRADE
    assert "limit: 5000," in _GRADE
    assert "A: { bg: '#15803d'" in _GRADE
    assert "F: { bg: '#dc2626'" in _GRADE
    assert "data-grade=" in _CHIP
    assert "overlayGradeFor(healthEntries, cluster.stationKey)" in _HOOK
    assert "useLiveMapHealthOverlay(overlayOn, icaos)" in _TABLE_DATA


def test_ux_2026_12_08_active_warnings_strip() -> None:
    severity = ["'sigmet'", "'vaa'", "'tca'", "'vona'", "'airmet'"]
    positions = [_WARNINGS_UTILS.index(token) for token in severity]
    assert positions == sorted(positions), (
        "severity order SIGMET, VAA, TCA, VONA, AIRMET"
    )
    assert "LIVE_MAP_WARNINGS_EMPTY = 'No active warnings in view.'" in _WARNINGS_UTILS
    assert "LIVE_MAP_WARNINGS_SHOW_ALL = 'Show all on map'" in _WARNINGS_UTILS
    assert "LIVE_MAP_WARNING_SILENT = 'Station silent'" in _WARNINGS_UTILS
    assert 'data-testid="live-map-warnings"' in _WARNINGS
    assert 'data-testid="live-map-warning-card"' in _WARNINGS
    assert "onShowAll={() => showAllHazards?.()}" in _VIEW


def test_ux_2026_12_08_dense_station_card() -> None:
    assert 'data-testid="live-map-station-keygrid"' in _CARD_SUMMARY
    assert 'data-testid="live-map-station-chips"' in _CARD_SUMMARY
    assert 'data-testid="live-map-station-actions"' in _CARD_SUMMARY
    assert 'data-testid="live-map-station-action-close"' in _CARD_SUMMARY
    assert "<StationDrilldownKeyGrid" in _CARD
    assert "<StationDrilldownActions" in _CARD
    # Existing ids stay.
    for test_id in (
        'data-testid="live-map-station-drilldown"',
        'data-testid="live-map-station-icao"',
        'testId="live-map-drill-metar"',
        'testId="live-map-drill-taf"',
        'data-testid="live-map-drill-speci"',
        'data-testid="live-map-drill-trend"',
    ):
        assert test_id in _CARD


def test_ux_2026_12_08_browser_coverage_exists() -> None:
    assert "TC-F37-020" in _E2E
    assert "TC-F37-021" in _E2E
    assert "TC-F37-022" in _E2E
