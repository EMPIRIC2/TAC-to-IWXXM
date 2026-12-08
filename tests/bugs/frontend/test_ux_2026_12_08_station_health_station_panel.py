"""UX-2026-12-08 - Station health per-station search, stat tiles and station panel.

The Station health page gets one wrapping filter row with a station search box
(ICAO list, prefix ``MK*`` or name) and a debounced typeahead, a stat tile row
(graded count, grade mix, ICAO 95 percent line, silent stations, live
evaluation one-liner), a height-capped Tier 1 matrix whose rows select a
station, and a full-width station panel fed by the detail and series routes.
The open station mirrors into ``?station=ICAO`` so a deep link opens its panel.
"""

from __future__ import annotations

from pathlib import Path

_ROOT = Path(__file__).resolve().parents[3]
_FE = _ROOT / "apps/frontend/src"
_COMPONENTS = _FE / "app/components"
_PAGE = (_COMPONENTS / "StationHealthPage.tsx").read_text(encoding="utf-8")
_FILTER_BAR = (_COMPONENTS / "StationHealthFilterBar.tsx").read_text(encoding="utf-8")
_STATS = (_COMPONENTS / "StationHealthStats.tsx").read_text(encoding="utf-8")
_PANEL = (_COMPONENTS / "StationHealthStationPanel.tsx").read_text(encoding="utf-8")
_PANEL_HEADER = (_COMPONENTS / "StationHealthStationPanelHeader.tsx").read_text(
    encoding="utf-8"
)
_SPARKLINE = (_COMPONENTS / "StationHealthSparkline.tsx").read_text(encoding="utf-8")
_PIVOT = (_COMPONENTS / "StationHealthTier1PivotTable.tsx").read_text(encoding="utf-8")
_DEFINITIONS = (_COMPONENTS / "StationHealthDefinitions.tsx").read_text(
    encoding="utf-8"
)
_SEARCH = (_FE / "utils/stationHealthSearch.ts").read_text(encoding="utf-8")
_STATION_API = (_FE / "utils/stationHealthStationApi.ts").read_text(encoding="utf-8")
_DETAIL_HOOK = (_FE / "utils/stationHealthStationDetail.ts").read_text(encoding="utf-8")
_URL = (_FE / "utils/stationHealthUrl.ts").read_text(encoding="utf-8")
_COPY = (_FE / "utils/stationHealthCopy.ts").read_text(encoding="utf-8")
_E2E = (_ROOT / "apps/e2e/f39-station-health.e2e.spec.ts").read_text(encoding="utf-8")


def test_ux_2026_12_08_search_box_routes_icao_lists_and_names() -> None:
    assert 'data-testid="station-health-station-search"' in _FILTER_BAR
    assert "ICAO, name or list: TTPP, MZBZ, MK*" in _COPY
    assert "station-health-station-suggestion-${row.icao}" in _FILTER_BAR
    assert "STATION_HEALTH_SEARCH_DEBOUNCE_MS = 250" in _SEARCH
    assert "export function classifyStationSearch" in _SEARCH
    assert "return { icao: tokens.slice(0, 50).join(',') };" in _SEARCH
    assert "return { q: trimmed.slice(0, 32) };" in _SEARCH
    assert "icao: search.icao," in _PAGE
    assert "q: search.q," in _PAGE
    assert "/station-health/stations?" in _STATION_API


def test_ux_2026_12_08_stat_tiles_and_eval_details_toggle() -> None:
    assert 'data-testid="station-health-stats"' in _STATS
    for tile in ("graded", "mix", "below-line", "silent", "eval"):
        assert f'data-testid="station-health-stat-{tile}"' in _STATS
    assert "station-health-grade-count-${row.grade}" in _STATS
    assert 'data-testid="station-health-eval-toggle"' in _STATS
    assert "<StationHealthEvalPanel onLoaded={setSnapshot} />" in _STATS


def test_ux_2026_12_08_matrix_rows_select_a_station() -> None:
    assert "onSelectStation?: (icao: string) => void;" in _PIVOT
    assert "max-h-[420px] overflow-auto" in _PIVOT
    assert (
        "onClick={onSelectStation ? () => onSelectStation(row.icao) : undefined}"
        in _PIVOT
    )
    assert "onSelectStation={selectStation}" in _PAGE


def test_ux_2026_12_08_station_panel_and_url_sync() -> None:
    assert 'data-testid="station-health-station-panel"' in _PANEL
    assert "useStationHealthStationDetail(icao)" in _PANEL
    assert "metric: 'metar_availability'," in _DETAIL_HOOK
    assert "window: '30d'," in _DETAIL_HOOK
    assert "bucket: '1d'," in _DETAIL_HOOK
    assert "/series?" in _STATION_API
    assert 'role="img"' in _SPARKLINE
    assert "aria-label={sparklineAriaLabel(points)}" in _SPARKLINE
    assert 'data-testid="station-health-panel-live-map"' in _PANEL_HEADER
    assert 'data-testid="station-health-panel-close"' in _PANEL_HEADER
    assert "STATION_HEALTH_URL_PARAM = 'station'" in _URL
    assert "search: readStationFromUrl()," in _PAGE
    assert "writeStationToUrl(selectedIcao);" in _PAGE


def test_ux_2026_12_08_definitions_drawer_and_browser_coverage() -> None:
    assert 'data-testid="station-health-definitions"' in _DEFINITIONS
    assert 'data-testid="station-health-score-help"' in _DEFINITIONS
    assert 'data-testid="station-health-metrics"' in _DEFINITIONS
    for case in ("TC-SH-016", "TC-SH-017", "TC-SH-018"):
        assert case in _E2E
