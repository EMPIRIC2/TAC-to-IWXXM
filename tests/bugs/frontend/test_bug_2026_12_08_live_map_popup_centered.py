"""BUG-2026-12-08 - the live map popup opened cut off at the top of the pane.

When an operator opens a station marker, a same-station cluster, or an area
shape on the Live map, ``centerPopup(layer, map)`` must run once after
``openPopup()`` and pan the map so the popup midpoint sits in the centre of the
map pane. Leaflet ``autoPan`` and ``keepInView`` stay off for all three popup
kinds. The corpus rows that own this behaviour must exist (FR-078 / FR-079 and
TC-F37-017 / TC-F37-018).
"""

from __future__ import annotations

from pathlib import Path

_ROOT = Path(__file__).resolve().parents[3]
_HELPERS = (_ROOT / "apps/frontend/src/utils/liveWorldMapHelpers.tsx").read_text(
    encoding="utf-8"
)
_FR_CSV = (_ROOT / "docs/functional-requirements.csv").read_text(encoding="utf-8")
_TEST_PLAN_CSV = (_ROOT / "docs/test-plan.csv").read_text(encoding="utf-8")


def test_bug_2026_12_08_popup_centers_once_with_leaflet_autopan_off() -> None:
    assert "export function centerPopup" in _HELPERS
    assert "map.panBy(" in _HELPERS
    assert "{ animate: true }" in _HELPERS
    assert _HELPERS.count("centerPopup(layer, map)") == 3
    assert _HELPERS.count("autoPan: false") == 3
    assert _HELPERS.count("keepInView: false") == 3


def test_bug_2026_12_08_corpus_rows_exist() -> None:
    assert "\nFR-078," in _FR_CSV
    assert "\nFR-079," in _FR_CSV
    assert "\nTC-F37-017," in _TEST_PLAN_CSV
    assert "\nTC-F37-018," in _TEST_PLAN_CSV
