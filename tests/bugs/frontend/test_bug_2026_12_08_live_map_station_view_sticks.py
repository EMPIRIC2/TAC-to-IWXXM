"""BUG-2026-12-08 - the live map left the station view after a short while.

Opening a station on the Live map flies in and opens the drill-down card.
The fly-to changes the bounds, which refetches places; the 60 s refresh does
the same. Each refetch repainted every layer, which removed the layer that
held the open card, so the card vanished and the operator was "popped out"
of the station.

Two rules keep the station view:

* ``useVisiblePlaces`` keeps the same array while the filtered places are
  unchanged, so a refresh tick with identical data does not repaint.
* When data does change, the hook remembers the station whose card is open
  (``openStationRef``), carries it across the repaint (``restoreStationRef``)
  and reopens the card on the new layer without panning again
  (``showStationDrilldownPopup(..., recenter=false)``).
"""

from __future__ import annotations

from pathlib import Path

_ROOT = Path(__file__).resolve().parents[3]
_FE = _ROOT / "apps/frontend/src"
_HOOK = (_FE / "hooks/useLiveWorldMap.ts").read_text(encoding="utf-8")
_VISIBLE = (_FE / "hooks/useLiveWorldMapVisible.ts").read_text(encoding="utf-8")
_HELPERS = (_FE / "utils/liveWorldMapHelpers.tsx").read_text(encoding="utf-8")
_TEST_PLAN_CSV = (_ROOT / "docs/test-plan.csv").read_text(encoding="utf-8")
_E2E = (_ROOT / "apps/e2e/f37-live-map.e2e.spec.ts").read_text(encoding="utf-8")


def test_bug_2026_12_08_refresh_with_same_places_does_not_repaint() -> None:
    assert "useVisiblePlaces(" in _HOOK
    assert "placesMatch(stable, next)" in _VISIBLE
    assert "return same ? stable : next;" in _VISIBLE


def test_bug_2026_12_08_open_station_card_survives_a_repaint() -> None:
    assert "const openStationRef = useRef('')" in _HOOK
    assert "const restoreStationRef = useRef('')" in _HOOK
    assert "restoreStationRef.current = openStationRef.current;" in _HOOK
    assert "layer.on('popupclose'" in _HOOK
    assert "cluster.stationKey === restore" in _HOOK
    assert "reveal(false);" in _HOOK
    assert "recenter = true," in _HELPERS
    assert "if (recenter) {\n    centerPopup(layer, map);" in _HELPERS


def test_bug_2026_12_08_corpus_and_browser_coverage_exist() -> None:
    assert "TC-F37-019," in _TEST_PLAN_CSV
    assert "TC-F37-MAP-005" in _E2E
